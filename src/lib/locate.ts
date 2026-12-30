import type { ElementContext } from '@/types';

export type Location = { text: string; url: string | null; action: string };

const blockMarker = /^(\/?)a11ye-block:(\d+(?:\.\d+)*)$/;
const diviClass = /^(et_pb_[a-z_]+?)_(\d+)(_tb_(?:header|body|footer))?$/;
const diviColumnWidth = /^et_pb_column_\d+_\d+$/;

const words = (value: string) => value.replace(/^et_pb_/, '').replace(/[-_]/g, ' ').replace(/\.default$/, '').replace(/^./, first => first.toUpperCase());

function withParams(url: string, params: Record<string, string>) {
    const result = new URL(url, window.location.href);
    Object.entries(params).forEach(([name, value]) => result.searchParams.set(name, value));
    return result.href;
}

/** Finds the nearest unclosed block comment before the element or one of its ancestors. */
function enclosingBlock(element: Element) {
    for (let node: Node = element; node.parentNode; node = node.parentNode) {
        let closed = 0;
        for (let sibling = node.previousSibling; sibling; sibling = sibling.previousSibling) {
            const match = sibling instanceof Comment ? blockMarker.exec(sibling.data) : null;
            if (!match) continue;
            if (match[1]) closed += 1;
            else if (closed) closed -= 1;
            else return { path: match[2], container: node };
        }
    }
    return null;
}

function diviModule(element: Element) {
    for (let node: Element | null = element; node; node = node.parentElement) {
        for (const name of node.classList) {
            const match = diviColumnWidth.test(name) ? null : diviClass.exec(name);
            if (match) return { node, type: match[1], suffix: match[3] ?? '' };
        }
    }
    return null;
}

/** Rendered modules of the same type and layout. Divi's own class numbers can skip values. */
function diviPeers(type: string, suffix: string) {
    return Array.from(document.querySelectorAll('[class*="et_pb_"]')).filter(node => Array.from(node.classList).some(name => {
        const match = diviColumnWidth.test(name) ? null : diviClass.exec(name);
        return match?.[1] === type && (match[3] ?? '') === suffix;
    }));
}

export function locate(element: Element, context: ElementContext): Location | null {
    const block = enclosingBlock(element);
    const elementor = element.closest('.elementor-element[data-id]');
    const divi = diviModule(element);
    const module = elementor && (!divi || divi.node.contains(elementor)) ? elementor : divi?.node;

    const info = block ? context.blocks[block.path] : undefined;
    if (block && info && !(module && block.container.contains(module))) {
        const kind = info.name.startsWith('acf/') ? 'ACF block' : 'Gutenberg block';
        const position = block.path.split('.').map(index => Number(index) + 1).join(' > ');
        return {
            text: `${kind}: ${info.title} (position ${position} in the page content)`,
            url: context.blockEditUrl && withParams(context.blockEditUrl, context.selectsBlocks ? { a11ye_block: block.path } : {}),
            action: context.selectsBlocks ? 'Edit this block' : 'Edit page',
        };
    }
    if (module && module === elementor) {
        const id = elementor.getAttribute('data-id') ?? '';
        const documentId = elementor.closest('[data-elementor-id]')?.getAttribute('data-elementor-id') ?? '';
        const type = elementor.getAttribute('data-widget_type') ?? elementor.getAttribute('data-element_type') ?? 'element';
        return {
            text: `Elementor ${elementor.hasAttribute('data-widget_type') ? 'widget' : 'element'}: ${words(type.replace(/\.default$/, ''))}`,
            url: /^\d+$/.test(documentId) ? withParams(context.postEditUrl, { post: documentId, action: 'elementor', a11ye_element: id }) : null,
            action: 'Edit in Elementor',
        };
    }
    if (divi) {
        const themeBuilder = divi.suffix !== '';
        const peers = diviPeers(divi.type, divi.suffix);
        const labels = themeBuilder ? undefined : context.diviLabels[divi.type];
        const rank = peers.indexOf(divi.node);
        const adminLabel = labels?.length === peers.length ? labels[rank] : null;
        return {
            text: `Divi ${words(divi.type)}${adminLabel ? ` "${adminLabel}"` : ''} (number ${rank + 1} of its kind${themeBuilder ? ', in a Theme Builder layout' : ''})`,
            url: themeBuilder ? context.themeBuilderUrl : context.visualBuilderUrl,
            action: themeBuilder ? 'Open Divi Theme Builder' : 'Open Divi Visual Builder',
        };
    }
    return null;
}

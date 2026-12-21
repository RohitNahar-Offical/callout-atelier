import { getIconIds, setIcon } from 'obsidian';
import { normalizeSmilAnimation, resolveRegisteredIconName, unwrapNestedSvg } from '../utils';

export interface RenderNormalizedIconResult {
    svg: SVGElement | null;
    isAnimated: boolean;
}

/**
 * Renders an icon into `iconEl` using Obsidian's fast-path `setIcon` first,
 * falling back to `lucide-` and case-insensitive registry lookup only if needed,
 * unwrapping nested `<svg>` wrappers, and normalizing SMIL/CSS animations.
 */
export function renderNormalizedIcon(
    iconEl: HTMLElement,
    iconName: string,
    options?: { standardSizeClass?: boolean; speed?: number; continuous?: boolean }
): RenderNormalizedIconResult {
    iconEl.empty();
    setIcon(iconEl, iconName);

    if (!iconEl.querySelector('svg')) {
        const alt = iconName.startsWith('lucide-') ? iconName.slice(7) : `lucide-${iconName}`;
        setIcon(iconEl, alt);
    }

    if (!iconEl.querySelector('svg') && typeof getIconIds === 'function') {
        const resolvedName = resolveRegisteredIconName(iconName, getIconIds());
        if (resolvedName && resolvedName !== iconName) {
            setIcon(iconEl, resolvedName);
        }
    }

    const svg = unwrapNestedSvg(iconEl);
    if (!svg) {
        iconEl.removeClass('sc-has-animated-icon');
        return { svg: null, isAnimated: false };
    }

    svg.addClass('svg-icon');
    if (options?.standardSizeClass) {
        svg.addClass('sc-icon-standard-size');
    }
    svg.removeAttribute('width');
    svg.removeAttribute('height');

    const isAnimated = normalizeSmilAnimation(svg, options?.speed ?? 0.3, Boolean(options?.continuous));
    iconEl.toggleClass('sc-has-animated-icon', isAnimated);

    if (isAnimated && iconEl.isConnected && svg.parentElement) {
        // Re-mount a fresh clone after mutating SMIL attributes so Chromium binds
        // scaled timings and continuous `sc_loop_*` syncbases from t=0 in Live Preview.
        const fresh = svg.cloneNode(true) as SVGElement;
        svg.parentElement.replaceChild(fresh, svg);
        return { svg: fresh, isAnimated };
    }

    return { svg, isAnimated };
}

const UI_TEMPLATE_CACHE_MAX = 100;
const uiIconTemplateCache = new Map<string, SVGElement>();
let uiSvgInstanceSeq = 0;
let uiPlayOnMountEnabled = true;

export function clearUiIconCache(): void {
    uiIconTemplateCache.clear();
}

/**
 * Controls whether newly mounted UI icons play their one-shot intro animation on mount.
 * Set to `false` during settings re-renders so unrelated icons don't all replay together.
 */
export function setUiIconPlayOnMount(enabled: boolean): void {
    uiPlayOnMountEnabled = enabled;
}

/**
 * Re-scopes internal SMIL animation `id`s and `begin`/`end` syncbase references
 * so multiple copies of the same animated SVG in one view never collide in Chromium.
 */
function cloneWithScopedSmilIds(template: SVGElement): SVGElement {
    const clone = template.cloneNode(true) as SVGElement;
    const idNodes = clone.querySelectorAll('[id]');
    if (idNodes.length === 0) return clone;

    const suffix = `_sc${++uiSvgInstanceSeq}`;
    const idMap = new Map<string, string>();
    for (let i = 0; i < idNodes.length; i++) {
        const el = idNodes[i];
        const oldId = el.getAttribute('id');
        if (!oldId) continue;
        const newId = `${oldId}${suffix}`;
        idMap.set(oldId, newId);
        el.setAttribute('id', newId);
    }

    if (idMap.size === 0) return clone;

    const anims = clone.querySelectorAll('animate, animateTransform, animateMotion, set');
    for (let i = 0; i < anims.length; i++) {
        const anim = anims[i];
        for (const attr of ['begin', 'end']) {
            const val = anim.getAttribute(attr);
            if (!val) continue;
            let updated = val;
            for (const [oldId, newId] of idMap) {
                if (updated.includes(oldId)) {
                    updated = updated.split(`${oldId}.`).join(`${newId}.`);
                }
            }
            if (updated !== val) {
                anim.setAttribute(attr, updated);
            }
        }
    }

    const urlRefNodes = clone.querySelectorAll('[mask], [clip-path], [fill], [stroke], [filter]');
    for (let i = 0; i < urlRefNodes.length; i++) {
        const node = urlRefNodes[i];
        for (const attr of ['mask', 'clip-path', 'fill', 'stroke', 'filter']) {
            const val = node.getAttribute(attr);
            if (!val || !val.includes('url(#')) continue;
            let updated = val;
            for (const [oldId, newId] of idMap) {
                updated = updated.split(`url(#${oldId})`).join(`url(#${newId})`);
            }
            if (updated !== val) {
                node.setAttribute(attr, updated);
            }
        }
    }

    return clone;
}

/**
 * Renders a UI chrome icon (Settings / Studio) with one-shot animation on load
 * and interactive replay on click over the icon or its parent button/tab/header.
 */
export function renderUiIcon(
    iconEl: HTMLElement,
    iconName: string,
    opts?: { playOnMount?: boolean }
): RenderNormalizedIconResult {
    let template = uiIconTemplateCache.get(iconName);
    if (!template) {
        const result = renderNormalizedIcon(iconEl, iconName, { continuous: false, speed: 1 });
        if (!result.svg || !result.isAnimated) {
            return result;
        }

        const anims = result.svg.querySelectorAll('animate, animateTransform, set');
        for (let i = 0; i < anims.length; i++) {
            const anim = anims[i];
            if (anim.getAttribute('repeatCount') === 'indefinite') {
                anim.setAttribute('repeatCount', '1');
                anim.setAttribute('fill', 'freeze');
            }
            const beginVal = anim.getAttribute('begin');
            if (beginVal && beginVal.includes(';')) {
                const firstTrigger = beginVal.split(';')[0].trim();
                anim.setAttribute('begin', firstTrigger || '0s');
            }
        }

        template = result.svg.cloneNode(true) as SVGElement;
        if (uiIconTemplateCache.size >= UI_TEMPLATE_CACHE_MAX) {
            for (const firstKey of uiIconTemplateCache.keys()) {
                uiIconTemplateCache.delete(firstKey);
                break;
            }
        }
        uiIconTemplateCache.set(iconName, template);
    }

    iconEl.empty();
    iconEl.addClass('sc-has-animated-icon');
    let activeSvg = cloneWithScopedSmilIds(template);
    iconEl.appendChild(activeSvg);

    const defaultPlay = iconName === 'generative-copy-text' ? false : uiPlayOnMountEnabled;
    const shouldPlayOnMount = opts?.playOnMount !== undefined ? opts.playOnMount : defaultPlay;
    if (!shouldPlayOnMount) {
        const svgRoot = activeSvg as unknown as { setCurrentTime?: (sec: number) => void };
        if (typeof svgRoot.setCurrentTime === 'function') {
            svgRoot.setCurrentTime(10);
        }
    }

    const triggerEl = iconEl.closest<HTMLElement>(
        'button, .sc-nav-tab, .sc-sub-tab, .sc-action-btn, .sc-settings-bento-head, .sc-bento-card-head'
    ) || iconEl;

    let lastReplayAt = 0;
    const replay = (): void => {
        if (!activeSvg.isConnected || !activeSvg.parentElement) return;
        const now = Date.now();
        if (now - lastReplayAt < 250) return;
        lastReplayAt = now;

        const fresh = cloneWithScopedSmilIds(template);
        activeSvg.parentElement.replaceChild(fresh, activeSvg);
        activeSvg = fresh;
    };

    triggerEl.addEventListener('click', replay, { passive: true });

    return { svg: activeSvg, isAnimated: true };
}

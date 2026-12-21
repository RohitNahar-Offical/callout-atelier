import { SpecialCalloutsSettings } from '../types';
import { renderNormalizedIcon } from '../ui/iconUtils';

/**
 * Manages callout icon application, cold-boot icon pack retries, Obsidian
 * post-render pencil-reset interception, and SMIL IntersectionObserver recovery.
 */
export class AnimatedIconController {
    private settings: SpecialCalloutsSettings;
    private readonly activeObservers: Set<MutationObserver>;
    private readonly allPendingTimeouts: Set<number>;
    private readonly onMissingElement: (iconEl: HTMLElement) => void;

    private animatedSvgObserver: IntersectionObserver | null = null;
    private readonly svgTemplates = new WeakMap<SVGElement, SVGElement>();
    private readonly svgVisibilityState = new WeakMap<SVGElement, 'initial-detached' | 'initial-connected' | 'visible' | 'offscreen'>();
    private readonly iconResetObservers = new WeakMap<HTMLElement, MutationObserver>();
    private readonly iconObserverRefs = new Map<MutationObserver, WeakRef<HTMLElement>>();
    private hasTrackedAnimatedIcons = false;

    constructor(
        settings: SpecialCalloutsSettings,
        activeObservers: Set<MutationObserver>,
        allPendingTimeouts: Set<number>,
        onMissingElement: (iconEl: HTMLElement) => void
    ) {
        this.settings = settings;
        this.activeObservers = activeObservers;
        this.allPendingTimeouts = allPendingTimeouts;
        this.onMissingElement = onMissingElement;
    }

    updateSettings(settings: SpecialCalloutsSettings): void {
        this.settings = settings;
    }

    restartAnimatedIcons(root: HTMLElement | null | undefined): void {
        if (!this.hasTrackedAnimatedIcons || !root) return;
        const svgs = root.querySelectorAll<SVGElement>('.callout-icon.sc-has-animated-icon svg');
        for (let i = 0; i < svgs.length; i++) {
            const targetSvg = svgs[i];
            if (!targetSvg.isConnected || !targetSvg.parentElement) continue;
            if (targetSvg.getBoundingClientRect().width === 0) continue;
            const template = this.svgTemplates.get(targetSvg);
            if (!template) continue;

            const fresh = template.cloneNode(true) as SVGElement;
            this.svgTemplates.set(fresh, template);
            this.svgVisibilityState.set(fresh, 'visible');
            this.animatedSvgObserver?.unobserve(targetSvg);
            targetSvg.parentElement.replaceChild(fresh, targetSvg);
            this.animatedSvgObserver?.observe(fresh);
        }
    }

    forceApplyIcon(iconEl: HTMLElement, iconName: string): void {
        if (!iconEl || !iconName) return;

        if (!this.applyResolvedIcon(iconEl, iconName)) {
            this.schedulePendingIconRetry(iconEl, iconName);
        }

        const timerId = window.setTimeout(() => {
            this.allPendingTimeouts.delete(timerId);
            if (!this.applyResolvedIcon(iconEl, iconName)) {
                this.schedulePendingIconRetry(iconEl, iconName);
            }
        }, 0);
        this.allPendingTimeouts.add(timerId);

        if (typeof MutationObserver !== 'undefined') {
            if (this.iconObserverRefs.size > 32) {
                this.pruneDisconnectedIconObservers();
            }
            const existingObserver = this.iconResetObservers.get(iconEl);
            if (existingObserver) {
                existingObserver.disconnect();
                this.activeObservers.delete(existingObserver);
                this.iconObserverRefs.delete(existingObserver);
                this.iconResetObservers.delete(iconEl);
            }

            const appliedKey = `${iconName}:${this.settings.continuousIconAnimation ? 'loop' : 'once'}`;
            const iconRef = new WeakRef(iconEl);
            let burstCount = 0;
            let burstWindowStart = 0;

            const observer = new MutationObserver(() => {
                const targetEl = iconRef.deref();
                if (!targetEl || !targetEl.isConnected) {
                    observer.disconnect();
                    this.activeObservers.delete(observer);
                    this.iconObserverRefs.delete(observer);
                    return;
                }
                const currentSvg = targetEl.querySelector('svg');
                if (currentSvg && currentSvg.getAttribute('data-sc-applied') === appliedKey) {
                    return;
                }

                // Rate-limit guard so competing plugins can never create a tight mutation loop
                const now = Date.now();
                if (now - burstWindowStart > 500) {
                    burstWindowStart = now;
                    burstCount = 0;
                }
                burstCount++;
                if (burstCount > 5) {
                    observer.disconnect();
                    this.activeObservers.delete(observer);
                    this.iconObserverRefs.delete(observer);
                    this.iconResetObservers.delete(targetEl);
                    return;
                }

                if (!this.applyResolvedIcon(targetEl, iconName)) {
                    this.schedulePendingIconRetry(targetEl, iconName);
                }
            });

            this.iconResetObservers.set(iconEl, observer);
            this.iconObserverRefs.set(observer, iconRef);
            this.activeObservers.add(observer);
            observer.observe(iconEl, { childList: true });
        }
    }

    private pruneDisconnectedIconObservers(): void {
        for (const [observer, ref] of this.iconObserverRefs) {
            const el = ref.deref();
            if (!el || !el.isConnected) {
                observer.disconnect();
                this.activeObservers.delete(observer);
                this.iconObserverRefs.delete(observer);
            }
        }
    }

    releaseIconObserver(iconEl: HTMLElement): void {
        const existingObserver = this.iconResetObservers.get(iconEl);
        if (existingObserver) {
            existingObserver.disconnect();
            this.activeObservers.delete(existingObserver);
            this.iconObserverRefs.delete(existingObserver);
            this.iconResetObservers.delete(iconEl);
        }
    }

    cleanup(): void {
        if (this.animatedSvgObserver) {
            this.animatedSvgObserver.disconnect();
            this.animatedSvgObserver = null;
        }
        for (const observer of this.iconObserverRefs.keys()) {
            observer.disconnect();
            this.activeObservers.delete(observer);
        }
        this.iconObserverRefs.clear();
        this.hasTrackedAnimatedIcons = false;
    }

    private applyResolvedIcon(iconEl: HTMLElement, iconName: string): boolean {
        const appliedKey = `${iconName}:${this.settings.continuousIconAnimation ? 'loop' : 'once'}`;
        const prevSvg = iconEl.querySelector('svg');
        if (prevSvg && prevSvg.getAttribute('data-sc-applied') === appliedKey) {
            iconEl.removeClass('sc-hidden');
            return true;
        }
        if (prevSvg && this.animatedSvgObserver) {
            this.animatedSvgObserver.unobserve(prevSvg);
        }

        iconEl.removeClass('sc-hidden');
        const { svg, isAnimated } = renderNormalizedIcon(iconEl, iconName, {
            standardSizeClass: true,
            continuous: Boolean(this.settings.continuousIconAnimation)
        });
        if (svg) {
            svg.setAttribute('data-sc-applied', appliedKey);
            if (isAnimated) {
                this.trackAnimatedSvg(svg);
            }
            return true;
        }

        this.onMissingElement(iconEl);
        return false;
    }

    private schedulePendingIconRetry(iconEl: HTMLElement, iconName: string): void {
        if (iconEl.getAttribute('data-sc-retry-for') === iconName) return;
        iconEl.setAttribute('data-sc-retry-for', iconName);

        const delays = [400, 1200, 2500, 5000, 8000];
        let step = 0;

        const attempt = () => {
            if (!iconEl.isConnected && step >= 2) {
                iconEl.removeAttribute('data-sc-retry-for');
                return;
            }
            if (this.applyResolvedIcon(iconEl, iconName)) {
                iconEl.removeAttribute('data-sc-retry-for');
                return;
            }
            if (step < delays.length) {
                const id = window.setTimeout(() => {
                    this.allPendingTimeouts.delete(id);
                    attempt();
                }, delays[step++]);
                this.allPendingTimeouts.add(id);
            } else {
                iconEl.removeAttribute('data-sc-retry-for');
            }
        };

        const firstId = window.setTimeout(() => {
            this.allPendingTimeouts.delete(firstId);
            attempt();
        }, delays[step++]);
        this.allPendingTimeouts.add(firstId);
    }

    private trackAnimatedSvg(svg: SVGElement): void {
        if (!this.animatedSvgObserver && typeof IntersectionObserver !== 'undefined') {
            this.animatedSvgObserver = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    const targetSvg = entry.target as SVGElement;
                    if (!entry.isIntersecting) {
                        this.svgVisibilityState.set(targetSvg, 'offscreen');
                        return;
                    }

                    const state = this.svgVisibilityState.get(targetSvg);
                    if (state === 'offscreen' || state === 'initial-detached') {
                        const template = this.svgTemplates.get(targetSvg);
                        if (template && targetSvg.parentElement) {
                            const fresh = template.cloneNode(true) as SVGElement;
                            this.svgTemplates.set(fresh, template);
                            this.svgVisibilityState.set(fresh, 'visible');
                            this.animatedSvgObserver?.unobserve(targetSvg);
                            targetSvg.parentElement.replaceChild(fresh, targetSvg);
                            this.animatedSvgObserver?.observe(fresh);
                            return;
                        }
                    }

                    this.svgVisibilityState.set(targetSvg, 'visible');
                });
            }, { root: null, threshold: 0.01 });
        }

        if (!this.svgTemplates.has(svg)) {
            this.svgTemplates.set(svg, svg.cloneNode(true) as SVGElement);
        }
        this.hasTrackedAnimatedIcons = true;
        this.svgVisibilityState.set(svg, svg.isConnected ? 'initial-connected' : 'initial-detached');
        this.animatedSvgObserver?.observe(svg);
    }
}

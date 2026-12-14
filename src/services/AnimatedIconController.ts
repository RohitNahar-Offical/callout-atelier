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
            const existingObserver = this.iconResetObservers.get(iconEl);
            if (existingObserver) {
                existingObserver.disconnect();
                this.activeObservers.delete(existingObserver);
            }

            let discTimerId: number | null = null;
            const observer = new MutationObserver(() => {
                if (discTimerId !== null) {
                    window.clearTimeout(discTimerId);
                    this.allPendingTimeouts.delete(discTimerId);
                }
                observer.disconnect();
                this.activeObservers.delete(observer);
                this.iconResetObservers.delete(iconEl);
                if (!this.applyResolvedIcon(iconEl, iconName)) {
                    this.schedulePendingIconRetry(iconEl, iconName);
                }
            });

            this.iconResetObservers.set(iconEl, observer);
            this.activeObservers.add(observer);
            observer.observe(iconEl, { childList: true });

            discTimerId = window.setTimeout(() => {
                if (discTimerId !== null) this.allPendingTimeouts.delete(discTimerId);
                observer.disconnect();
                this.activeObservers.delete(observer);
                this.iconResetObservers.delete(iconEl);
            }, 150);
            this.allPendingTimeouts.add(discTimerId);
        }
    }

    cleanup(): void {
        if (this.animatedSvgObserver) {
            this.animatedSvgObserver.disconnect();
            this.animatedSvgObserver = null;
        }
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

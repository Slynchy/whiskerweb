import isMobileLib from "is-mobile";

/**
 * Whether the game is running on a phone or, by default, a tablet (including iPads,
 * which report a desktop browser). Useful for picking lighter graphics settings: these
 * devices have dense screens and far less GPU power than a desktop.
 * @param _includeTablets Count tablets as mobile; defaults to true
 */
export function isMobile(_includeTablets: boolean = true): boolean {
  return isMobileLib({
    tablet: _includeTablets,
    featureDetect: _includeTablets,
  });
}

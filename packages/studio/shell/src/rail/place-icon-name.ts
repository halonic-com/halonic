import { type PlaceIconName, placeIconNames } from "@halonicjs/studio-kit";

/**
 * Whether the kit has a drawing for this icon name. The rail and the phone's bottom navigation both
 * ask, so an entry whose icon the kit hasn't drawn yet shows the dashed ring in both.
 *
 * @example
 * isPlaceIconName(entry.icon) ? <PlaceIcon name={entry.icon} /> : <DashedRingIcon />
 */
export function isPlaceIconName(name: string): name is PlaceIconName {
  return (placeIconNames as readonly string[]).includes(name);
}

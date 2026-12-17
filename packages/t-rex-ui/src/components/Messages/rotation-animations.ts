import type { RotationAnimation } from './types';

export const ROTATION_MS = 500;
export const ROTATION_EASING = 'cubic-bezier(.4,0,.2,1)';

const FACING = 'brightness(1)';
const TURNED_AWAY = 'brightness(0.6)';

export const rotationKeyframes = (
  animation: RotationAnimation,
  height: number
): { enter: Keyframe[]; leave: Keyframe[] } => {
  switch (animation) {
    case 'flip': {
      // A cube turning on its horizontal axis: the axis sits half the bar's
      // height behind it. Its faces stay opaque, or the page shows through;
      // they darken as they turn away instead.
      const transformOrigin = `50% 50% ${-height / 2}px`;
      return {
        enter: [
          {
            transform: 'rotateX(-90deg)',
            filter: TURNED_AWAY,
            transformOrigin,
          },
          { transform: 'rotateX(0deg)', filter: FACING, transformOrigin },
        ],
        leave: [
          { transform: 'rotateX(0deg)', filter: FACING, transformOrigin },
          { transform: 'rotateX(90deg)', filter: TURNED_AWAY, transformOrigin },
        ],
      };
    }
    case 'slide':
      return {
        enter: [
          { transform: 'translateX(100%)' },
          { transform: 'translateX(0)' },
        ],
        leave: [
          { transform: 'translateX(0)' },
          { transform: 'translateX(-100%)' },
        ],
      };
    case 'fade':
      // Only the incoming banner fades, over the outgoing one, so the bar is
      // never see-through.
      return {
        enter: [{ opacity: 0 }, { opacity: 1 }],
        leave: [{ opacity: 1 }, { opacity: 1 }],
      };
    default:
      return {
        enter: [
          { transform: 'translateY(100%)' },
          { transform: 'translateY(0)' },
        ],
        leave: [
          { transform: 'translateY(0)' },
          { transform: 'translateY(-100%)' },
        ],
      };
  }
};

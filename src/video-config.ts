// Shared video settings for the Sako studio.
// Vertical short format: 1080x1920 at 30 fps.

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_FPS = 30;

// Duration is matched to the voiceover in script.txt.
// script.txt has 36 words. At about 2.5 words per second that is ~14.4 s.
// Add a short tail (~0.6 s) and round to a full second: 15 s = 450 frames.
// Update this value whenever script.txt changes:
//   durationInFrames ≈ (words / 2.5) * 30 + small tail (15-30 frames).
export const DURATION_IN_FRAMES = 450;

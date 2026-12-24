/* The fireplaces. To add one, put its files in media/ and add an entry here; a button appears for it.
 *
 *   seconds  the exact length of the loop                      keys   seconds where the file has a keyframe (always a join between clips)
 *   focus    how far across to look when a tall phone screen shows only the middle square, 0 left .. 100 right
 *   cracks   when a log pops in the picture, so the sound can pop with it
 *   The first in the list is the one that opens; index.html loads its still early, so change that line too.
 *   For the Yule log mode, which wanders from one to the next:
 *   fire     where the middle of the fire is, across and down, as parts of the picture
 *   quiet    from .. to, seconds of the loop in which nothing is going on, so it may leave
 *   often    how much more often than the others it comes        rise   seconds its light takes to come up, if not 2.9 (longer for a bright room)
 *   tv       the last of those again, the same pictures in an ordinary MP4 instead of one cut into pieces: ffmpeg -i X.h264.mp4 -c copy -use_editlist 0 -movflags +faststart X.tv.mp4
 *   video    best first; the page uses the first one this device plays easily, and the last one everywhere else */
window.FIREPLACES = [
  { id: 'clay', name: 'Clay', seconds: 120, keys: [0, 40, 80], focus: 82, cracks: [65.7], poster: 'media/clay.jpg',
    fire: [0.445, 0.62], quiet: [[0, 16], [40, 56], [72, 88], [104, 120]], often: 1.7,
    video: [{ src: 'media/clay.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }], tv: 'media/clay.tv.mp4' },
  { id: 'nextgen', name: 'Next-gen', seconds: 96, keys: [0, 48], focus: 77.7, cracks: [36], poster: 'media/nextgen.jpg',
    fire: [0.415, 0.67], quiet: [[0, 32], [48, 80]],
    video: [{ src: 'media/nextgen.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }], tv: 'media/nextgen.tv.mp4' },
  { id: 'voxel', name: 'Voxel', seconds: 120, keys: [0, 40, 80], focus: 66.7, cracks: [70.4], poster: 'media/voxel.jpg',
    fire: [0.49, 0.58], quiet: [[0, 8], [40, 48], [80, 96]],
    video: [{ src: 'media/voxel.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }], tv: 'media/voxel.tv.mp4' },
  { id: 'pixel', name: 'Pixel', seconds: 112, keys: [0, 40, 80], focus: 69, cracks: [103.4], poster: 'media/pixel.png',
    fire: [0.432, 0.64], quiet: [[0, 16], [32, 48], [72, 88]],
    video: [{ src: 'media/pixel.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }], tv: 'media/pixel.tv.mp4' },
  { id: 'paper', name: 'Paper', seconds: 112, keys: [0, 40, 80], focus: 88, cracks: [], poster: 'media/paper.jpg',
    fire: [0.5, 0.64], quiet: [[0, 16], [32, 48], [72, 88]], rise: 3.9,
    video: [{ src: 'media/paper.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }], tv: 'media/paper.tv.mp4' }
];

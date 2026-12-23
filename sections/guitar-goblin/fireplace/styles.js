/* The fireplaces. To add one, put its files in media/ and add an entry here; a button appears for it.
 *
 *   seconds  the exact length of the loop                      keys   seconds where the file has a keyframe (always a join between clips)
 *   focus    how far across to look when a tall phone screen shows only the middle square, 0 left .. 100 right
 *   cracks   when a log pops in the picture, so the sound can pop with it
 *   The first in the list is the one that opens; index.html loads its still early, so change that line too.
 *   video    best first; the page uses the first one this device plays easily, and the last one everywhere else */
window.FIREPLACES = [
  { id: 'clay', name: 'Clay', seconds: 120, keys: [0, 40, 80], focus: 82, cracks: [65.7], poster: 'media/clay.jpg',
    video: [{ src: 'media/clay.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }] },
  { id: 'nextgen', name: 'Next-gen', seconds: 48, keys: [0], focus: 77.7, cracks: [], poster: 'media/nextgen.jpg',
    video: [{ src: 'media/nextgen.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }] },
  { id: 'voxel', name: 'Voxel', seconds: 120, keys: [0, 40, 80], focus: 66.7, cracks: [70.4], poster: 'media/voxel.jpg',
    video: [{ src: 'media/voxel.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }] },
  { id: 'pixel', name: 'Pixel', seconds: 112, keys: [0, 40, 80], focus: 69, cracks: [103.4], poster: 'media/pixel.png',
    video: [{ src: 'media/pixel.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }] },
  { id: 'paper', name: 'Paper', seconds: 112, keys: [0, 40, 80], focus: 88, cracks: [], poster: 'media/paper.jpg',
    video: [{ src: 'media/paper.h264.mp4', type: 'video/mp4; codecs="avc1.640029"' }] }
];

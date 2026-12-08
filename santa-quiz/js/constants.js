var SQ = SQ || {};

// 16:9 for a desktop / projector presentation. 480x270 scales by exactly
// x4 to 1920x1080, so every pixel stays a crisp square at full HD.
SQ.WIDTH = 480;
SQ.HEIGHT = 270;

SQ.COLORS = {
    black: '#0a0806',
    // stable woodwork (used for frames, panels and the procedural backdrop)
    woodDark: '#2a1810',
    woodMid: '#4e2e1c',
    woodLight: '#7a4a2a',
    woodHi: '#a8703e',
    // card / dialogue panels
    paper: '#f6ecd6',
    paperDark: '#d8c49a',
    ink: '#1c120a',
    // festive accents
    gold: '#ffcc33',
    candle: '#ffb347',
    candleDark: '#c8681a',
    red: '#c4252b',
    redDark: '#7e1418',
    green: '#2f8f4e',
    greenDark: '#1d5a32',
    pine: '#1f4a2e',
    // night + snow
    nightSky: '#0e1430',
    nightSky2: '#1b2450',
    stars: '#fdf6d8',
    moon: '#f2ecd0',
    snow: '#eef4fb',
    snowShade: '#b8c8dc',
    // characters
    skin: '#f0c19a',
    skinShade: '#d39a72',
    beard: '#f4f4f0',
    beardShade: '#c9cdd6',
    fur: '#8a5a32',
    furDark: '#5e3a1e',
    furLight: '#b98a5a',
    antler: '#e6d2a8',
    white: '#f8f6ee'
};

SQ.KEYS = {
    SPACE: ' ',
    ENTER: 'Enter'
};

SQ.MAX_STRIKES = 3;   // lanterns in the stable window

// Point-and-click layout: a painted scene on top, the black interface panel
// (status, dialogue choices) underneath -- the classic 90s adventure split.
SQ.ART_H = 206;    // a 21:9 painting drawn full width; the panel covers its floor
SQ.RENDER_SCALE = 4; // backing store is 1920x1080 so the paintings keep their detail
SQ.SCENE_H = 206;  // the whole 21:9 painting (480x206); the panel fills the 64px below

// Speech colours. Each speaker gets their own, adventure-game style: text
// floats over the scene in that colour with a black outline, no boxes.
SQ.SPEECH = {
    santa: '#ff8c78',
    narrator: '#f4f0ff'
};
// Interface panel colours.
SQ.PANEL = {
    bg: '#06040c',
    rule: '#3a2a66',
    choice: '#b08cff',
    choiceHover: '#ffe94a',
    letter: '#6f5aa8',
    right: '#5ef08a',
    wrong: '#ff5a5a'
};

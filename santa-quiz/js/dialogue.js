// Santa's between-question lines. The pool depends on how the room did on
// the previous question, with two special beats that override it: the
// last-lantern panic, and the build-up to Rudolph.
//
// Keep lines under ~130 characters: the panel wraps at roughly 47 characters
// and has room for three lines.
var SQ = SQ || {};

SQ.SANTA_LINES = {
    // Before Dasher.
    opening: [
        'RIGHT THEN. DASHER FIRST -- HE\'S ALWAYS THE EASIEST TO WAKE. WELL, USUALLY.',
        'LET\'S START WITH DASHER. LEAN IN CLOSE AND MIND HIS ANTLERS.'
    ],
    // The room got the last one right.
    correct: [
        'HO HO HO! UP HE JUMPS! RIGHT, WHO\'S NEXT?',
        'MARVELLOUS! THAT\'S ANOTHER ONE OFF THE NAUGHTY... I MEAN, SLEEPY LIST.',
        'WONDERFUL! MRS CLAUS WILL BE SO PLEASED. SHE WAS STARTING TO GIVE ME THE LOOK.',
        'SPLENDID! I MIGHT ACTUALLY MAKE IT TO AUSTRALIA BEFORE BREAKFAST.',
        'BRILLIANT! YOU\'RE ON MY NICE LIST FOR LIFE.',
        'HO HO HO! THE ELVES ARE CHEERING. WELL, THE ONES WHO AREN\'T ALSO ASLEEP.'
    ],
    // The room got it wrong.
    wrong: [
        'OH DEAR, OH DEAR. HE JUST ROLLED OVER AND STARTED SNORING LOUDER.',
        'NOT QUITE. AND THERE GOES A LANTERN... NEVER MIND. CHIN UP!',
        'HMM. I THINK HE HEARD THAT AND DECIDED TO SLEEP IN OUT OF PROTEST.',
        'WRONG ONE, I\'M AFRAID. STILL, I\'VE SEEN ELVES DO WORSE.'
    ],
    // Nobody answered in time.
    none: [
        'NOTHING? NOT EVEN A GUESS? HE\'S DREAMING OF CARROTS NOW. WE\'VE LOST HIM.',
        'SILENCE IS GOLDEN, BUT IT DOESN\'T WAKE A REINDEER.'
    ],
    // Two lanterns out -- one more miss cancels Christmas.
    lastChance: [
        'ONE LANTERN LEFT! ONE MORE WRONG ANSWER AND CHRISTMAS IS CANCELLED. NO PRESSURE. HO... HO...',
        'STEADY NOW. ONE LANTERN LEFT. THINK OF THE CHILDREN. THINK OF THE MINCE PIES.'
    ],
    // Before Rudolph, who is always last.
    rudolph: [
        'THE FOG IS ROLLING IN... I CAN\'T FLY WITHOUT RUDOLPH\'S NOSE. THIS IS THE BIG ONE!',
        'JUST RUDOLPH LEFT. FOG\'S THICK AS PORRIDGE OUT THERE. WAKE HIM AND WE\'RE AWAY!'
    ]
};

// Picks a line without repeating the one used last time for that pool.
(function () {
    var lastPick = {};
    SQ.pickLine = function (pool) {
        var lines = SQ.SANTA_LINES[pool] || SQ.SANTA_LINES.correct;
        if (lines.length === 1) return lines[0];
        var i, prev = lastPick[pool];
        do { i = Math.floor(Math.random() * lines.length); } while (i === prev);
        lastPick[pool] = i;
        return lines[i];
    };
})();

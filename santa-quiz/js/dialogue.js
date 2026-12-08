// Santa's between-question lines. The pool depends on how the room did on
// the previous question, with two special beats that override it: the
// last-lantern panic, and the build-up to Rudolph.
//
// Keep lines under ~130 characters so Santa's speech stays within two lines
// over the painting.
var SQ = SQ || {};

SQ.SANTA_LINES = {
    // Before Dasher.
    opening: [
        'Right then. Dasher first -- he\'s always the easiest to wake. Well, usually.',
        'Let\'s start with Dasher. Lean in close and mind his antlers.'
    ],
    // The room got the last one right.
    correct: [
        'Ho ho ho! Up he jumps! Right, who\'s next?',
        'Marvellous! That\'s another one off the naughty... I mean, sleepy list.',
        'Wonderful! Mrs Claus will be so pleased. She was starting to give me the look.',
        'Splendid! I might actually make it to Australia before breakfast.',
        'Brilliant! You\'re on my nice list for life.',
        'Ho ho ho! The elves are cheering. Well, the ones who aren\'t also asleep.'
    ],
    // The room got it wrong.
    wrong: [
        'Oh dear, oh dear. He just rolled over and started snoring louder.',
        'Not quite. And there goes a lantern... never mind. Chin up!',
        'Hmm. I think he heard that and decided to sleep in out of protest.',
        'Wrong one, I\'m afraid. Still, I\'ve seen elves do worse.'
    ],
    // Nobody answered in time.
    none: [
        'Nothing? Not even a guess? He\'s dreaming of carrots now. We\'ve lost him.',
        'Silence is golden, but it doesn\'t wake a reindeer.'
    ],
    // Two lanterns out -- one more miss cancels Christmas.
    lastChance: [
        'One lantern left! One more wrong answer and Christmas is cancelled. No pressure. Ho... ho...',
        'Steady now. One lantern left. Think of the children. Think of the mince pies.'
    ],
    // Before Rudolph, who is always last.
    rudolph: [
        'The fog is rolling in... I can\'t fly without Rudolph\'s nose. This is the big one!',
        'Just Rudolph left. Fog\'s thick as porridge out there. Wake him and we\'re away!'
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

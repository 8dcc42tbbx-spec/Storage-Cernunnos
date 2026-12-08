// Nine questions, one per reindeer, in the order they're woken. Rudolph is
// always last -- he's the finale.
//
// Christmas pop culture: movies, TV, music and traditions. Correct answers
// are spread across the letters (C,B,D,A,C,A,B,D,C) so the room can't coast
// on a positional pattern. Numeric option sets stay in ascending order --
// scrambling those to hit a letter would read as a mistake.
//
// Text limits (the canvas font is a fixed 6px per character):
//   question  <= ~140 chars (3 lines)
//   option    <= 42 chars
//   fact      <= ~140 chars (3 tight lines above the options)
var SQ = SQ || {};

SQ.QUESTIONS = [
    {
        reindeer: 'dasher',
        category: 'MOVIES',
        question: 'IN HOME ALONE, WHERE ARE THE MCCALLISTERS FLYING WHEN THEY ACCIDENTALLY LEAVE KEVIN BEHIND?',
        options: ['NEW YORK', 'FLORIDA', 'PARIS', 'LONDON'],
        correct: 2,
        fact: 'PARIS! IN THE SEQUEL THE FAMILY HEADS FOR FLORIDA WHILE KEVIN ENDS UP ALONE IN NEW YORK.'
    },
    {
        reindeer: 'dancer',
        category: 'MUSIC',
        question: 'IN WHAT YEAR WAS MARIAH CAREY\'S "ALL I WANT FOR CHRISTMAS IS YOU" FIRST RELEASED?',
        options: ['1989', '1994', '1999', '2004'],
        correct: 1,
        fact: '1994 -- BUT IT DIDN\'T REACH NUMBER 1 ON THE US BILLBOARD HOT 100 UNTIL DECEMBER 2019, 25 YEARS LATER.'
    },
    {
        reindeer: 'prancer',
        category: 'MOVIES',
        question: 'IN ELF, BUDDY SAYS ELVES STICK TO FOUR MAIN FOOD GROUPS: CANDY, CANDY CANES, CANDY CORNS AND... WHAT?',
        options: ['GINGERBREAD', 'HOT CHOCOLATE', 'EGGNOG', 'SYRUP'],
        correct: 3,
        fact: 'SYRUP! WHICH EXPLAINS WHY BUDDY POURS IT ALL OVER HIS BREAKFAST SPAGHETTI.'
    },
    {
        reindeer: 'vixen',
        category: 'TRADITIONS',
        question: 'WHICH COUNTRY IS CREDITED WITH STARTING THE TRADITION OF THE DECORATED CHRISTMAS TREE?',
        options: ['GERMANY', 'ENGLAND', 'NORWAY', 'USA'],
        correct: 0,
        fact: 'GERMANY, AROUND THE 1500S. QUEEN VICTORIA\'S GERMAN HUSBAND, PRINCE ALBERT, MADE IT A CRAZE IN BRITAIN.'
    },
    {
        reindeer: 'comet',
        category: 'TV',
        question: 'THE SIMPSONS\' VERY FIRST FULL EPISODE, IN 1989, WAS A CHRISTMAS SPECIAL. WHAT WAS IT CALLED?',
        options: [
            'MIRACLE ON EVERGREEN TERRACE',
            'MARGE BE NOT PROUD',
            'SIMPSONS ROASTING ON AN OPEN FIRE',
            'GRIFT OF THE MAGI'
        ],
        correct: 2,
        fact: 'SIMPSONS ROASTING ON AN OPEN FIRE -- THE ONE WHERE THE FAMILY ADOPTS SANTA\'S LITTLE HELPER.'
    },
    {
        reindeer: 'cupid',
        category: 'MUSIC',
        question: 'BOB GELDOF CO-WROTE BAND AID\'S 1984 HIT "DO THEY KNOW IT\'S CHRISTMAS?" WITH WHICH MUSICIAN?',
        options: ['MIDGE URE', 'BONO', 'STING', 'GEORGE MICHAEL'],
        correct: 0,
        fact: 'MIDGE URE OF ULTRAVOX. BONO, STING AND GEORGE MICHAEL ALL SANG ON THE RECORD.'
    },
    {
        reindeer: 'donner',
        category: 'MOVIES',
        question: 'IN DIE HARD, WHAT IS THE NAME OF THE LA SKYSCRAPER WHERE THE CHRISTMAS PARTY IS HELD?',
        options: ['GRUBER BUILDING', 'NAKATOMI PLAZA', 'TAKAGI TOWER', 'MCCLANE CENTRE'],
        correct: 1,
        fact: 'NAKATOMI PLAZA -- REALLY FOX PLAZA, 20TH CENTURY FOX\'S OWN OFFICE TOWER IN CENTURY CITY.'
    },
    {
        reindeer: 'blitzen',
        category: 'TRADITIONS',
        question: 'IN ICELAND, HOW MANY MISCHIEVOUS YULE LADS VISIT CHILDREN IN THE NIGHTS BEFORE CHRISTMAS?',
        options: ['3', '7', '9', '13'],
        correct: 3,
        fact: '13 -- ONE A NIGHT, LEAVING GIFTS IN SHOES ON THE WINDOWSILL. NAUGHTY KIDS GET A ROTTEN POTATO.'
    },
    {
        reindeer: 'rudolph',
        category: 'TV',
        question: 'IN THE 1964 STOP-MOTION TV SPECIAL RUDOLPH THE RED-NOSED REINDEER, WHAT DOES HERMEY THE ELF WANT TO BE?',
        options: ['A TOYMAKER', 'A PILOT', 'A DENTIST', 'A CHEF'],
        correct: 2,
        fact: 'A DENTIST! HE LATER PUTS IT TO GOOD USE PULLING THE ABOMINABLE SNOW MONSTER\'S TEETH.'
    }
];

// Display name + accent colour (collar / fallback art) per reindeer.
SQ.REINDEER = {
    dasher:  { name: 'DASHER',  accent: '#3a7bd5' },
    dancer:  { name: 'DANCER',  accent: '#e26aa8' },
    prancer: { name: 'PRANCER', accent: '#e0a526' },
    vixen:   { name: 'VIXEN',   accent: '#8a52c8' },
    comet:   { name: 'COMET',   accent: '#4cc9d8' },
    cupid:   { name: 'CUPID',   accent: '#d8344a' },
    donner:  { name: 'DONNER',  accent: '#7a8696' },
    blitzen: { name: 'BLITZEN', accent: '#f2d43a' },
    rudolph: { name: 'RUDOLPH', accent: '#2f8f4e' }
};

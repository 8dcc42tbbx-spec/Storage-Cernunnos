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
        category: 'Movies',
        question: 'In Home Alone, where are the McCallisters flying when they accidentally leave Kevin behind?',
        options: ['New York', 'Florida', 'Paris', 'London'],
        correct: 2,
        fact: 'Paris! In the sequel the family heads for Florida while Kevin ends up alone in New York.'
    },
    {
        reindeer: 'dancer',
        category: 'Music',
        question: 'In what year was Mariah Carey\'s "All I Want for Christmas Is You" first released?',
        options: ['1989', '1994', '1999', '2004'],
        correct: 1,
        fact: '1994 -- but it didn\'t reach number 1 on the US Billboard Hot 100 until December 2019, 25 years later.'
    },
    {
        reindeer: 'prancer',
        category: 'Movies',
        question: 'In Elf, Buddy says elves stick to four main food groups: candy, candy canes, candy corns and... what?',
        options: ['Gingerbread', 'Hot chocolate', 'Eggnog', 'Syrup'],
        correct: 3,
        fact: 'Syrup! Which explains why Buddy pours it all over his breakfast spaghetti.'
    },
    {
        reindeer: 'vixen',
        category: 'Traditions',
        question: 'Which country is credited with starting the tradition of the decorated Christmas tree?',
        options: ['Germany', 'England', 'Norway', 'USA'],
        correct: 0,
        fact: 'Germany, around the 1500s. Queen Victoria\'s German husband, Prince Albert, made it a craze in Britain.'
    },
    {
        reindeer: 'comet',
        category: 'TV',
        question: 'The Simpsons\' very first full episode, in 1989, was a Christmas special. What was it called?',
        options: [
            'Miracle on Evergreen Terrace',
            'Marge Be Not Proud',
            'Simpsons Roasting on an Open Fire',
            'Grift of the Magi'
        ],
        correct: 2,
        fact: 'Simpsons Roasting on an Open Fire -- the one where the family adopts Santa\'s Little Helper.'
    },
    {
        reindeer: 'cupid',
        category: 'Music',
        question: 'Bob Geldof co-wrote Band Aid\'s 1984 hit "Do They Know It\'s Christmas?" with which musician?',
        options: ['Midge Ure', 'Bono', 'Sting', 'George Michael'],
        correct: 0,
        fact: 'Midge Ure of Ultravox. Bono, Sting and George Michael all sang on the record.'
    },
    {
        reindeer: 'donner',
        category: 'Movies',
        question: 'In Die Hard, what is the name of the LA skyscraper where the Christmas party is held?',
        options: ['Gruber Building', 'Nakatomi Plaza', 'Takagi Tower', 'McClane Centre'],
        correct: 1,
        fact: 'Nakatomi Plaza -- really Fox Plaza, 20th Century Fox\'s own office tower in Century City.'
    },
    {
        reindeer: 'blitzen',
        category: 'Traditions',
        question: 'In Iceland, how many mischievous Yule Lads visit children in the nights before Christmas?',
        options: ['3', '7', '9', '13'],
        correct: 3,
        fact: '13 -- one a night, leaving gifts in shoes on the windowsill. Naughty kids get a rotten potato.'
    },
    {
        reindeer: 'rudolph',
        category: 'TV',
        question: 'In the 1964 stop-motion TV special Rudolph the Red-Nosed Reindeer, what does Hermey the elf want to be?',
        options: ['A toymaker', 'A pilot', 'A dentist', 'A chef'],
        correct: 2,
        fact: 'A dentist! He later puts it to good use pulling the Abominable Snow Monster\'s teeth.'
    }
];

// Display name + accent colour (collar / fallback art) per reindeer.
SQ.REINDEER = {
    dasher:  { name: 'Dasher',  accent: '#3a7bd5' },
    dancer:  { name: 'Dancer',  accent: '#e26aa8' },
    prancer: { name: 'Prancer', accent: '#e0a526' },
    vixen:   { name: 'Vixen',   accent: '#8a52c8' },
    comet:   { name: 'Comet',   accent: '#4cc9d8' },
    cupid:   { name: 'Cupid',   accent: '#d8344a' },
    donner:  { name: 'Donner',  accent: '#7a8696' },
    blitzen: { name: 'Blitzen', accent: '#f2d43a' },
    rudolph: { name: 'Rudolph', accent: '#2f8f4e' }
};

/* Every tag the page knows, in the order it is shown: [name, icon, the note that appears on hover, colour].
   The colour is a hue from 0 to 360: 0 pink-red, 30 red, 60 orange, 100 yellow, 145 green, 200 cyan, 255 blue, 300 purple, 345 pink.
   Light, dark and selected shades are worked out from it. To add a tag, add a line here and use the same name in scenarios.json. */
window.TAGS = {
  Mood: [
    ['Comedy', '😂', 'Played for laughs: awkward timing, bad luck and worse excuses.', 62],
    ['Fluff', '💝', 'Warm, sweet and gentle. Low stakes and soft feelings.', 350],
    ['Angst', '💔', 'Heartache, guilt, grief or a choice that is going to hurt.', 255],
    ['Smut', '❤️‍🔥', 'Explicitly sexual, or clearly about to be. Adults only.', 14],
    ['Enemies to Lovers', '⚔️', 'They start out as rivals, or on opposite sides, with sparks between them.', 38],
    ['Horror', '🔪', 'Meant to unsettle: something is wrong, or something is coming.', 140],
    ['Dead Dove', '🕊️', 'Dark or disturbing themes, and exactly what it says it is. Read with care.', 285]
  ],
  Theme: [
    ['Magical', '🔮', 'Magic, curses, spirits or the supernatural are at work.', 305],
    ['Sci-Fi', '🛸', 'Spaceships, future cities or technology that does not exist yet.', 205],
    ['Historical', '🏰', 'Set in a past era, whether a real one or an imagined one.', 52],
    ['Royalty', '👑', 'Crowns, courts, nobles and heirs.', 76],
    ['Politics', '📜', 'Power, war, treaties or rebellion drive the story.', 28],
    ['Religion', '⛪', 'Gods, cults, rituals or a bargain for a soul.', 232],
    ['Detective', '🕵️', 'A crime, a case or a secret to get to the bottom of.', 170],
    ['Philosophy', '📕', 'Asks a bigger question about life, death, duty or what is real.', 12],
    ['Music Mania', '💽', 'Inspired by, or based on, a specific song.', 332]
  ],
  Character: [
    ['Hero', '🦸', 'The character protects people, with or without a cape.', 258],
    ['Villain', '🦹', 'The character is one of the bad guys, or is well on the way.', 322],
    ['Non-human', '🦄', 'The character is something other than human.', 296],
    ['Demi-Human', '🧬', 'Mostly human, with animal ears, horns, a tail or similar.', 186],
    ['Monster', '👿', 'A demon, dragon, goblin, slime or other creature plays a main part.', 278],
    ['Furry', '🐺', 'An animal character who walks, talks and dresses like a person.', 64],
    ['Giant', '🗿', 'Somebody or something here is enormous.', 110],
    ['Robot', '🤖', 'A robot, a thinking machine or a mech plays a main part.', 218],
    ['Vampire', '🧛', 'The character is a vampire.', 20],
    ['Alien', '👽', 'The character comes from another planet.', 150],
    ['Elf', '🧝', 'The character is an elf, long ears and long life included.', 126]
  ],
  Dynamic: [
    ['Dominant', '⛓️', 'The character takes charge.', 24],
    ['Submissive', '🙇', 'The character would rather follow, or is easily flustered into it.', 338],
    ['Switch', '🌗', 'The character can lead or follow, or the two of you are evenly matched.', 270]
  ],
  Who: [
    ['Female', '👩‍🦰', 'The character is a woman.', 2],
    ['Male', '👱‍♂️', 'The character is a man.', 242],
    ['Non-binary', '🌈', 'The character is non-binary.', 100],
    ['Trans', '🏳️‍⚧️', 'The character is transgender.', 212],
    ['Multiple', '👭', 'You are dealing with more than one character.', 176],
    ['AnyPOV', '👤', 'Works whatever gender you play.', 264],
    ['FemPov', '👩', 'Written for you to play a woman.', 346],
    ['MalePov', '👨', 'Written for you to play a man.', 228],
    ['WLW', '👩‍❤️‍👩', 'Women loving women.', 36],
    ['MLM', '👨‍❤️‍👨', 'Men loving men.', 190]
  ]
};

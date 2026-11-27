// Lyrics for hymns added after data.js, keyed by the hymn's id in the app ('v' + the YouTube video id).
// Each item is one verse; a line break inside a verse is \n. A verse starting with * is shown as the chorus.
(() => {
  if (typeof LYRICS === 'undefined') return;
  const add = {

    // The Gates of Zion || የጽዮን ደጆች  (youtu.be/TXX2GFgB-Yg)
    'vTXX2GFgB-Yg': [
      'የጽዮን ደጆች ቅኔ ተሞሉ\nለድንግል ክብር እልል እያሉ\nእንደ ነጭ እንቁ የሚያበራ\nአርፈናል ስሟን ስንጠራ',
      'The gates of Zion fill with Poetry\nVoices rising to praise Virgin Mary\nJust like a white pearl shining brightly\nHer name is a refuge to many',
      'To your beloved name, full of power and grace\nWe your children arise with instruments of praise\nThe seal of your blessing, lives in our hearts truly\nWhen our lips say “Mariam” we are filled with relief',
      'Coming to your doorsteps, we have received freely\nThe knowledge of worship, the gift of poetry\nLeaning on your shoulders, we escaped the abyss\nZion is steeped in praise, flowing with joyfulness',
      'The counsel of the wise remained concealed from sight\nYet mysteries were revealed to the children’s pure minds (cf matthew 11:25)\nBethlehem did rejoice, hearing of the Good News\nFrom the City of God, Love was gathered as fruit',
      'With your triumphant Son, with Christ who is our strength\nWe climbed effortlessly up the mountain of death\nThe taste of your fruit has, given our hearts true rest\nHenceforth we’ll live in peace, no longer in distress'
    ]

  };
  Object.keys(add).forEach(id => { if (!LYRICS[id]) LYRICS[id] = add[id]; });
})();

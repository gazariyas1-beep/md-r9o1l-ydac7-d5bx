// Lyrics for hymns added after data.js, keyed by the hymn's id in the app ('v' + the YouTube video id).
// Each item is one verse; a line break inside a verse is \n. A verse starting with * is shown as the chorus.
(() => {
  if (typeof LYRICS === 'undefined') return;
  const add = {

    // Believing in You we rise || አምነን ተነሥተናል  (youtu.be/XSLgu_W5cD4)
    'vXSLgu_W5cD4': [
      '*አምነን ተነሥተናል ስምኽን ይዘን\nፍቅርኽን ማዳንኽን ተስፋ እያደረግን\nአብረኸን ስትወጣ እናሸንፋለን\nቀኝኽ ስትረዳን ምድርን እንወርሳለን',
      '*Believing in You we rise, and in faith we will stand,\nYour mercy and Your love are the hope in our hand,\nwhen You are with us we will triumph by Your command,\nwhen You are leading us, we’ll gain the Promised land',
      'Abraham he believed and was counted righteous, (Genesis 15:6)\nhe heard your Word and left, his kin and his riches, (Genesis 12:1-4)\nTrusting your Lordship he, was faithful and obeyed,\nso, in spirit, in flesh, You blessed all of his ways',
      'with Him we can all pass through the fiery wall (Isaiah 43:2)\nthe One we believe in, He will not let us fall\nGod will not forsake us at the Jordan river (Joshua 3 & 4)\nOur Lord will keep His word, and he will deliver (Joshua 21:45)',
      'Kings were victorious from the sword they were saved, (Hebrews 11:33-34)\nthey closed the lions mouth, the fire they escaped, (Daniel 3:23-25, 6:22)\nrejecting worldly things they relied on Your Name,\nthey were all appointed and honored for their faith',
      'Rowing all of our boats we’ve reached the waterside,\nand we threw our nets upon the right hand side, (John 21:6)\nso that our efforts will not be vain pursuit,\nguide us, our Father, and let this work bear fruit'
    ],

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

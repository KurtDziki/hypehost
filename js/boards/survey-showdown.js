// SURVEY SHOWDOWN — a Feud-style survey game board.
// Each pad: id, label, sub (small caption), sound (built-in id from synth.js),
// bus (music | sfx | crowd | timer), mode (toggle | retrigger | overlap | hold),
// loop, gain (dB trim), key (keyboard shortcut),
// variants (how many built-in takes to generate), order (sequential | random).
//
// Modes:  toggle    tap to start, tap again to fade out
//         retrigger tap restarts from the top
//         overlap   every tap adds another copy (stacking)
//         hold      plays only while the pad is held down

export default {
  id: 'survey-showdown',
  name: 'Survey Showdown',
  tagline: 'Feud-style survey game',
  sections: [
    {
      title: 'Show Open & Close', color: '#ffc23d', pads: [
        { id: 'theme_intro', label: 'Theme Intro', sub: 'Show open', sound: 'theme_intro', bus: 'music', mode: 'toggle', key: '1' },
        { id: 'walkon_bed', label: 'Walk-On Bed', sub: 'Family intros', sound: 'walkon_bed', bus: 'music', mode: 'toggle', loop: true, gain: -3, key: '2' },
        { id: 'bumper', label: 'Commercial Bumper', sub: 'In / out of break', sound: 'bumper', bus: 'music', mode: 'retrigger', key: '3' },
        { id: 'theme_outro', label: 'Theme Outro', sub: 'Credits', sound: 'theme_outro', bus: 'music', mode: 'toggle', loop: true, key: '4' },
      ],
    },
    {
      title: 'Face-Off', color: '#2de2ff', pads: [
        { id: 'buzz_a', label: 'Buzz-In', sub: 'Team A', sound: 'buzz_a', bus: 'sfx', mode: 'retrigger', key: '5' },
        { id: 'buzz_b', label: 'Buzz-In', sub: 'Team B', sound: 'buzz_b', bus: 'sfx', mode: 'retrigger', key: '6' },
        { id: 'faceoff_bed', label: 'Face-Off Bed', sub: 'Tension loop', sound: 'faceoff_bed', bus: 'music', mode: 'toggle', loop: true, gain: -4, key: '7' },
      ],
    },
    {
      title: 'The Board', color: '#3ddc84', pads: [
        { id: 'survey_says', label: 'Survey Says!', sub: 'Answer ding', sound: 'survey_says', bus: 'sfx', mode: 'retrigger', key: '8', big: true },
        { id: 'number_one', label: '#1 Answer', sub: 'Top answer', sound: 'number_one', bus: 'sfx', mode: 'retrigger', key: '9' },
        { id: 'answer_flip', label: 'Answer Flip', sub: 'Board reveal', sound: 'answer_flip', bus: 'sfx', mode: 'overlap', key: '0' },
        { id: 'good_answer', variants: 3, order: 'random', label: 'Good Answer!', sub: 'Crowd cheer', sound: 'good_answer', bus: 'crowd', mode: 'overlap', key: 'q' },
        { id: 'point_tally', label: 'Point Tally', sub: 'Bank points', sound: 'point_tally', bus: 'sfx', mode: 'retrigger', key: 'w' },
      ],
    },
    {
      title: 'Strikes', color: '#ff3b4f', pads: [
        { id: 'strike', label: 'Strike ✕', sub: 'Wrong answer', sound: 'strike', bus: 'sfx', mode: 'retrigger', key: 'e', big: true },
        { id: 'big_strike', label: 'Third Strike', sub: '✕ ✕ ✕', sound: 'big_strike', bus: 'sfx', mode: 'retrigger', key: 'r' },
      ],
    },
    {
      title: 'Steal', color: '#a855f7', pads: [
        { id: 'steal_bed', label: 'Steal Bed', sub: 'Huddle tension', sound: 'steal_bed', bus: 'music', mode: 'toggle', loop: true, gain: -3, key: 't' },
        { id: 'steal_success', label: 'Steal!', sub: 'Success', sound: 'steal_success', bus: 'sfx', mode: 'retrigger', key: 'y' },
        { id: 'steal_fail', label: 'Steal Fails', sub: 'Sad horn', sound: 'steal_fail', bus: 'sfx', mode: 'retrigger', key: 'u' },
      ],
    },
    {
      title: 'Winners', color: '#ff9f1c', pads: [
        { id: 'round_win', label: 'Round Win', sub: 'Sting', sound: 'round_win', bus: 'sfx', mode: 'retrigger', key: 'i' },
        { id: 'game_win', label: 'Team Wins!', sub: 'Game over', sound: 'game_win', bus: 'sfx', mode: 'retrigger', key: 'o' },
      ],
    },
    {
      title: 'Fast Money', color: '#ff2d87', pads: [
        { id: 'fastmoney_theme', label: 'Fast Money', sub: 'Theme loop', sound: 'fastmoney_theme', bus: 'music', mode: 'toggle', loop: true, gain: -2, key: 'p' },
        { id: 'timer_20', label: '20 Sec Clock', sub: 'Player 1', sound: 'timer_20', bus: 'timer', mode: 'toggle', key: 'a' },
        { id: 'timer_25', label: '25 Sec Clock', sub: 'Player 2', sound: 'timer_25', bus: 'timer', mode: 'toggle', key: 's' },
        { id: 'times_up', label: "Time's Up", sub: 'Buzzer', sound: 'times_up', bus: 'timer', mode: 'retrigger', key: 'd' },
        { id: 'fm_reveal', label: 'Answer Reveal', sub: 'Points ding', sound: 'fm_reveal', bus: 'sfx', mode: 'overlap', key: 'f' },
        { id: 'duplicate', label: 'Duplicate', sub: 'Try again', sound: 'duplicate', bus: 'sfx', mode: 'retrigger', key: 'g' },
        { id: 'zero_points', label: 'Zero Points', sub: 'Bwomp', sound: 'zero_points', bus: 'sfx', mode: 'retrigger', key: 'h' },
        { id: 'fm_win', label: '200 Points!', sub: 'Big win', sound: 'fm_win', bus: 'sfx', mode: 'retrigger', key: 'j', big: true },
      ],
    },
    {
      title: 'Crowd', color: '#60a5fa', pads: [
        { id: 'applause_short', variants: 3, order: 'random', label: 'Applause', sub: 'Short', sound: 'applause_short', bus: 'crowd', mode: 'overlap', key: 'z' },
        { id: 'applause_long', variants: 2, order: 'random', label: 'Applause', sub: 'Long', sound: 'applause_long', bus: 'crowd', mode: 'retrigger', key: 'x' },
        { id: 'cheer', variants: 3, order: 'random', label: 'Cheer', sub: 'Big reaction', sound: 'cheer', bus: 'crowd', mode: 'overlap', key: 'c' },
        { id: 'ooh', variants: 3, order: 'random', label: 'Ooooh', sub: 'So close', sound: 'ooh', bus: 'crowd', mode: 'overlap', key: 'v' },
        { id: 'laughter', variants: 3, order: 'random', label: 'Laughter', sub: 'Crowd laugh', sound: 'laughter', bus: 'crowd', mode: 'overlap', key: 'b' },
        { id: 'drumroll', label: 'Drumroll', sub: 'Build-up', sound: 'drumroll', bus: 'sfx', mode: 'retrigger', key: 'n' },
      ],
    },
  ],
};

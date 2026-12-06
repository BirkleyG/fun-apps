// "Ahh-AHHH!" — a short synthesized choir chord, played when a chapter is completed.
export function playChoir() {
  try {
    const ctx = new (window.AudioContext||window.webkitAudioContext)();

    const makeVoice = (fund, detuneCents, startT, endT, peakGain) => {
      const osc   = ctx.createOscillator();
      const gain  = ctx.createGain();
      const f1    = ctx.createBiquadFilter(); // "Ah" formant ~800 Hz
      const f2    = ctx.createBiquadFilter(); // brightness ~1200 Hz
      const vib   = ctx.createOscillator();  // vibrato LFO
      const vibG  = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.value = fund * Math.pow(2, detuneCents/1200);

      // Vibrato
      vib.frequency.value = 5.2;
      vibG.gain.value = 3.5;
      vib.connect(vibG);
      vibG.connect(osc.frequency);

      // Formants (simulate "Ah" vowel)
      f1.type = "bandpass"; f1.frequency.value = 800;  f1.Q.value = 4.5;
      f2.type = "bandpass"; f2.frequency.value = 1150; f2.Q.value = 5;

      const mixer = ctx.createGain();
      mixer.gain.value = 0.5;

      osc.connect(f1); osc.connect(f2);
      f1.connect(mixer); f2.connect(mixer);
      mixer.connect(gain);
      gain.connect(ctx.destination);

      // Envelope
      gain.gain.setValueAtTime(0, ctx.currentTime + startT);
      gain.gain.linearRampToValueAtTime(peakGain, ctx.currentTime + startT + 0.18);
      gain.gain.setValueAtTime(peakGain, ctx.currentTime + endT - 0.14);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + endT);

      osc.start(ctx.currentTime + startT);
      vib.start(ctx.currentTime + startT);
      osc.stop(ctx.currentTime + endT + 0.05);
      vib.stop(ctx.currentTime + endT + 0.05);
    };

    // "Ahh" — soft chord on G4 (4 voices, slightly detuned for warmth)
    const G4 = 392;
    [[-18,-6,0,14]].flat().forEach(d => makeVoice(G4, d, 0, 0.42, 0.11));

    // "AHHH!" — triumphant chord on C5 (5 voices, louder)
    const C5 = 523;
    [[-20,-7,0,8,20]].flat().forEach(d => makeVoice(C5, d, 0.52, 1.45, 0.19));

  } catch(e) {}
}

// A single short action timeline, shared by the renderer and controlled-time checks.
export function actionPose(seconds: number, action: string, retaliation: boolean, defeated: boolean) {
  const t = Math.max(0, seconds);
  const pulse = (start: number, duration: number) => t < start || t > start + duration ? 0 : Math.sin((t - start) / duration * Math.PI);
  const strike = action === 'strike' ? pulse(0, .34) : 0;
  const reply = retaliation && !defeated ? pulse(.32, .28) : 0;
  const jar = action === 'bomb' && t < .25 ? Math.min(1, t / .25) : null;
  const impact = (action === 'strike' || action === 'bomb') && t >= (action === 'bomb' ? .23 : .14)
    ? Math.max(0, 1 - (t - (action === 'bomb' ? .23 : .14)) / .22) : 0;
  const fall = defeated ? Math.max(0, Math.min(1, (t - .2) / .4)) : 0;
  return { strike, reply, jar, impact, fall, guard: action === 'guard' ? pulse(.27, .3) : 0, heal: action === 'heal' ? pulse(0, .55) : 0 };
}

/** SI long-channel current. Use 0 ≤ channel voltage ≤ overdrive. */
export const channelCurrent = (beta: number, u: number, v: number) =>
  beta * (u * v - (v * v) / 2);

// SonarRoomState — owns ping counters, cooldown, gap state.
// Pure data: no scene access, no logging.

export type GapState = "none" | "tight" | "clear";

export class SonarRoomState {
  pulseCount: number = 0;          // accepted pings
  ignoredPingCount: number = 0;    // pings rejected by cooldown
  lastPulseTime: number = -1e9;    // seconds (getTime()) of last ACCEPTED ping
  gapCm: number = -1;              // last measured rounded gap, -1 = never measured
  gapState: GapState = "none";
  stale: boolean = false;          // true after the armchair moved since the last measurement

  /** Accept if nowSec - lastPulseTime >= cooldownSec; ignored pings do not reset lastPulseTime. */
  tryConsumePing(nowSec: number, cooldownSec: number): boolean {
    if (nowSec - this.lastPulseTime >= cooldownSec) {
      this.pulseCount++;
      this.lastPulseTime = nowSec;
      return true;
    }
    this.ignoredPingCount++;
    return false;
  }

  /** Records a measurement and classifies it against the clear threshold. */
  setGap(cm: number, clearThresholdCm: number): GapState {
    this.gapCm = cm;
    this.gapState = cm >= clearThresholdCm ? "clear" : "tight";
    this.stale = false;
    return this.gapState;
  }

  /** Marks the current measurement stale; returns true only if state changed. */
  markStale(): boolean {
    if (this.gapState !== "none" && !this.stale) {
      this.stale = true;
      return true;
    }
    return false;
  }

  /** "60 cm, too tight" | "90 cm, clear" | "" for none. */
  static formatGapText(cm: number, state: GapState): string {
    const rounded: number = Math.round(cm);
    if (state === "tight") {
      return rounded + " cm, too tight";
    }
    if (state === "clear") {
      return rounded + " cm, clear";
    }
    return "";
  }

  /** 250 -> "2.5 m", 1000 -> "10.0 m". */
  static formatMeters(cm: number): string {
    return (cm / 100).toFixed(1) + " m";
  }
}

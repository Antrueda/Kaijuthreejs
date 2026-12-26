/**
 * Air recovery is a limited resource: it can only be spent while airborne,
 * and is replenished when the fighter lands or respawns.
 */
export interface AirRecoveryState {
  isOnFloor: boolean;
  recoveryAvailable: boolean;
  heavyChargeTimer: number;
  hasGrabTarget: boolean;
}

export function canPerformAirRecovery(state: AirRecoveryState): boolean {
  return (
    !state.isOnFloor &&
    state.recoveryAvailable &&
    state.heavyChargeTimer <= 0 &&
    !state.hasGrabTarget
  );
}

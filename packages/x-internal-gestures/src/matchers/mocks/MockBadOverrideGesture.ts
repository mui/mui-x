import { Gesture } from '../../core';

export class MockBadOverrideGesture extends Gesture<string> {
  protected readonly state = {};

  public readonly isSinglePhase!: false;

  public readonly eventType!: never;

  protected readonly optionsType!: never;

  public readonly mutableOptionsType!: { preventDefault?: boolean };

  public readonly mutableStateType!: never;

  protected resetState(): void {}

  public clone(): MockBadOverrideGesture {
    return new MockBadOverrideGesture({
      name: this.name,
    });
  }
}

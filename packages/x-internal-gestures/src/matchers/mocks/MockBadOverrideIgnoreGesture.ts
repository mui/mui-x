import { Gesture } from '../../core';

export class MockBadOverrideIgnoreGesture extends Gesture<string> {
  protected readonly state = {};

  public readonly isSinglePhase!: false;

  public readonly eventType!: never;

  protected readonly optionsType!: never;

  public readonly mutableOptionsType!: { preventDefault?: boolean };

  public readonly mutableStateType!: never;

  protected resetState(): void {}

  public clone(overrides?: Record<string, unknown>): MockBadOverrideIgnoreGesture {
    return new MockBadOverrideIgnoreGesture({
      name: this.name,
      preventDefault: true,
      ...overrides,
    });
  }
}

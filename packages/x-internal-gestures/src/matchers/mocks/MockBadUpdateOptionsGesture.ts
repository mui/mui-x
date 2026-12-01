import { Gesture } from '../../core';

export class MockBadUpdateOptionsGesture extends Gesture<string> {
  protected readonly state = {};

  public readonly isSinglePhase!: false;

  public readonly eventType!: never;

  protected readonly optionsType!: never;

  public readonly mutableOptionsType!: { preventDefault?: boolean };

  public readonly mutableStateType!: never;

  protected resetState(): void {}

  public clone(overrides?: Record<string, unknown>): MockBadUpdateOptionsGesture {
    return new MockBadUpdateOptionsGesture({
      name: this.name,
      ...overrides,
    });
  }

  // We remove the updateOptions implementation
  protected updateOptions(): void {}
}

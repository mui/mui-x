import { Gesture } from '../../core';
import { MockState } from './MockState';

export class MockBadUpdateStateGesture extends Gesture<string> {
  protected state: MockState = {
    isDragging: false,
    startPosition: { x: 0, y: 0 },
  };

  public readonly isSinglePhase!: false;

  public readonly eventType!: never;

  protected readonly optionsType!: never;

  public readonly mutableOptionsType!: never;

  public readonly mutableStateType!: MockState;

  protected resetState(): void {
    this.state = {
      isDragging: false,
      startPosition: { x: 0, y: 0 },
    };
  }

  public clone(overrides?: Record<string, unknown>): MockBadUpdateStateGesture {
    return new MockBadUpdateStateGesture({
      name: this.name,
      ...overrides,
    });
  }

  // Override updateState to prevent updates
  // This simulates a broken implementation
  protected updateState(_: this['mutableStateType']): void {
    // Deliberately do nothing
  }
}

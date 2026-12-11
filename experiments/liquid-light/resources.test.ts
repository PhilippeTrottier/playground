import { expect, it, vi } from 'vitest';
import { allocateResources } from './resources.ts';

it('releases partial allocations when buffer creation fails or throws', () => {
  const program = {} as WebGLProgram;
  for (const throws of [false, true]) {
    const context = {
      createProgram: () => program,
      createBuffer: () => {
        if (throws) throw new Error('allocation failed');
        return null;
      },
      deleteProgram: vi.fn(),
    };
    expect(() => allocateResources(context)).toThrow();
    expect(context.deleteProgram).toHaveBeenCalledWith(program);
  }
});

it('does not allocate a buffer without a program or delete successful allocations', () => {
  const createBuffer = vi.fn(() => ({}));
  const deleteProgram = vi.fn();
  expect(() =>
    allocateResources({ createProgram: () => null, createBuffer, deleteProgram }),
  ).toThrow();
  expect(createBuffer).not.toHaveBeenCalled();
  const program = {} as WebGLProgram;
  expect(
    allocateResources({ createProgram: () => program, createBuffer, deleteProgram }).program,
  ).toBe(program);
  expect(deleteProgram).not.toHaveBeenCalled();
});

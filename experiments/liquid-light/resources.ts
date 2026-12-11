interface Allocator {
  createProgram(): WebGLProgram | null;
  createBuffer(): WebGLBuffer | null;
  deleteProgram(program: WebGLProgram): void;
}

export function allocateResources(context: Allocator) {
  const program = context.createProgram();
  if (!program) throw new Error('Could not allocate the graphics program.');
  try {
    const buffer = context.createBuffer();
    if (!buffer) throw new Error('Could not allocate the graphics buffer.');
    return { program, buffer };
  } catch (error) {
    context.deleteProgram(program);
    throw error;
  }
}

# Review notes

This is an improvement to the existing experiment. All implementation, documentation, image and checks are scoped to this folder. No shared code or dependencies are proposed.

The generator deliberately changes the composition of existing island numbers. Settings URLs still validate and restore the same seed/season/light/relief/grove controls; they now produce the refined generator's output. Camera pose remains local, as before.

Known scope: these are decorative dioramas, not navigable settlements or a construction game. Roads are visual stone/stair routes. Some buildings can be occluded at particular camera angles; orbit and zoom reveal them. Low-relief worlds have less space for planting, so a full grove setting need not produce the same tree count for every seed.

Performance remains sensitive to the GPU. Adaptive drawing resolution preserves control/text clarity while reducing scene raster cost. Headless SwiftShader timings and desktop concurrency are diagnostic, not a claim about hardware performance. Touch checks use viewport emulation. Audio output and lifecycle can be measured here; a physical listening review remains outstanding.

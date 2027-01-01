# AGENTS.md

## 1. Purpose

This document defines the technical standards, architectural principles, and development guidelines that all AI agents must follow when working on this project.

The objective is to build a performant, maintainable, modular, and extensible browser-based voxel game using the NOA engine.

## 2. Core Development Principles

- Write clean, efficient, readable, and maintainable code.
- Follow DRY (Don't Repeat Yourself), KISS (Keep It Simple), and YAGNI (You Aren't Gonna Need It).
- Reuse existing functions, modules, utilities, components, and assets whenever possible.
- Prefer extending existing implementations over creating duplicate implementations.
- Maintain a single source of truth for shared logic and state.
- Prefer composition over inheritance.
- Maintain clear separation of concerns.
- Avoid unnecessary abstractions and premature optimization.
- Design for extensibility without introducing unnecessary complexity.
- Prioritize correctness, performance, and maintainability over development speed.

## 3. Repository Awareness

Before implementing any change:

- Inspect the existing project structure.
- Understand the relevant architecture and execution flow.
- Search for existing implementations that can be reused.
- Identify dependencies and potential side effects.
- Follow established naming conventions and coding patterns.
- Read relevant project documentation.
- Verify the installed versions of libraries and frameworks.

Never assume that a function, module, dependency, or engine API exists without verification.

Do not introduce parallel implementations of functionality that already exists.

## 4. Architecture

- Organize code into cohesive, independently maintainable modules.
- Keep engine integration separate from application-specific logic wherever practical.
- Separate rendering, world management, input, physics, assets, configuration, and user interface responsibilities.
- Avoid tightly coupled modules.
- Avoid circular dependencies.
- Expose clear and minimal public interfaces.
- Keep internal implementation details private wherever possible.
- Use dependency injection where it provides meaningful benefits.
- Avoid unnecessary global variables and mutable global state.
- Do not create monolithic files or classes that handle unrelated responsibilities.
- Introduce new architectural patterns only when justified by actual requirements.

## 5. NOA Engine Guidelines

- Prefer native NOA engine functionality over custom implementations.
- Reuse existing engine systems for world management, chunk handling, entities, rendering, input, and physics where appropriate.
- Verify engine APIs against the installed version and official documentation.
- Do not directly modify engine internals or dependency source files without explicit approval.
- Keep custom extensions isolated from engine internals.
- Avoid replacing working engine functionality unnecessarily.
- Respect engine lifecycle events and resource management requirements.
- Avoid duplicating state already maintained by the engine.
- Ensure custom systems remain compatible with the engine's execution model.

## 6. Code Reusability

- Extract genuinely shared logic into reusable modules.
- Centralize common calculations, coordinate conversions, validation, and configuration.
- Reuse materials, textures, meshes, and other resources wherever appropriate.
- Avoid copying and pasting implementations between modules.
- Prefer configurable implementations over multiple nearly identical implementations.
- Keep reusable utilities focused and independent of unrelated systems.
- Do not introduce abstractions solely to eliminate small amounts of incidental duplication.

## 7. Performance Requirements

Browser performance is a primary requirement.

### CPU

- Avoid unnecessary computations inside frequently executed functions.
- Avoid processing unchanged data.
- Prefer event-driven updates when continuous polling is unnecessary.
- Distribute expensive operations across multiple frames when appropriate.
- Use Web Workers for suitable CPU-intensive workloads when justified.
- Avoid blocking the main thread.
- Use efficient algorithms and appropriate data structures.
- Avoid repeatedly scanning large collections.

### Memory

- Minimize unnecessary object and array allocations in hot paths.
- Avoid retaining references to unused objects.
- Use typed arrays for large numerical datasets where appropriate.
- Reuse temporary objects and buffers when beneficial.
- Use object pooling for frequently created and destroyed objects when profiling demonstrates a benefit.
- Dispose of unused resources correctly.
- Prevent memory leaks caused by event listeners, timers, subscriptions, and persistent references.

### Rendering

- Minimize unnecessary draw calls.
- Reuse textures, materials, and geometry.
- Use batching and instancing where appropriate.
- Avoid unnecessary mesh creation and rebuilding.
- Respect visibility and distance-based rendering optimizations.
- Avoid expensive shaders and effects without evaluating their performance impact.
- Provide configurable quality settings when necessary.
- Do not perform expensive synchronous GPU operations during normal gameplay.

### World and Chunk Processing

- Reuse the engine's chunk management infrastructure.
- Avoid processing the entire world when only a local region requires updates.
- Avoid unnecessary chunk regeneration.
- Update only affected regions when practical.
- Keep world-generation operations deterministic where applicable.
- Bound processing queues and caches to prevent uncontrolled resource growth.
- Prioritize nearby and visible regions when scheduling expensive operations.

## 8. Execution Loop

- Respect the engine's existing update and rendering lifecycle.
- Do not create additional independent animation loops without justification.
- Keep frame-dependent and time-dependent operations clearly separated.
- Use delta time appropriately.
- Avoid expensive allocations, logging, DOM operations, and asynchronous requests inside per-frame callbacks.
- Run systems at the frequency they actually require.
- Ensure time-sensitive calculations remain consistent across different frame rates.
- Prevent large frame delays from causing unstable simulation behavior.

## 9. State Management

- Define clear ownership of state.
- Avoid maintaining multiple independent copies of the same state.
- Keep persistent state separate from temporary runtime state.
- Use explicit state transitions where appropriate.
- Avoid hidden mutations and unpredictable side effects.
- Ensure asynchronous operations cannot introduce inconsistent state.
- Validate externally loaded or persisted data.
- Version persistent data formats when backward compatibility becomes necessary.

## 10. Resource and Asset Management

- Organize assets using consistent naming and directory conventions.
- Load shared assets once and reuse them.
- Avoid embedding large assets directly in source code.
- Optimize textures, models, audio, and other resources for browser delivery.
- Load nonessential assets lazily when appropriate.
- Avoid unnecessary network requests.
- Track resource ownership and dispose of resources when no longer required.
- Use assets with appropriate licenses.
- Do not introduce copyrighted or externally sourced assets without verifying usage rights.

## 11. Configuration

- Centralize shared configuration values.
- Avoid unexplained magic numbers.
- Use descriptive constants for meaningful values.
- Separate development and production configuration where necessary.
- Do not hardcode environment-specific paths or URLs.
- Keep configuration straightforward and easy to modify.
- Do not introduce configuration options for values that have no reasonable need to change.

## 12. Dependencies

- Prefer existing project dependencies and native browser APIs.
- Do not install new dependencies when existing functionality is sufficient.
- Evaluate bundle size, performance, maintenance status, licensing, and compatibility before introducing dependencies.
- Avoid large libraries for trivial functionality.
- Do not upgrade, downgrade, or replace dependencies without a valid reason.
- Maintain reproducible dependency installations using the project's lockfile.
- Never manually modify installed dependency files.

## 13. Error Handling

- Handle expected errors explicitly.
- Provide meaningful error messages.
- Avoid silently swallowing exceptions.
- Do not use broad exception handling to conceal implementation defects.
- Validate external inputs and loaded data.
- Handle asynchronous failures correctly.
- Ensure initialization failures are diagnosable.
- Prefer graceful degradation where appropriate.
- Do not introduce unnecessary defensive checks for conditions guaranteed by established internal contracts.

## 14. Browser Compatibility

- Ensure compatibility with modern desktop and mobile browsers.
- Account for different screen resolutions and device capabilities.
- Avoid unnecessary assumptions about hardware performance.
- Handle browser resizing, visibility changes, and focus changes appropriately.
- Ensure initialization and cleanup work correctly across browser lifecycle events.
- Avoid platform-specific functionality unless required.
- Keep initial loading times and production bundle sizes as small as practical.

## 15. Security

- Treat external input and persisted data as untrusted.
- Never expose secrets, private credentials, or sensitive configuration in client-side code.
- Avoid unsafe dynamic code execution.
- Avoid unnecessary external scripts.
- Prevent uncontrolled resource allocation from invalid inputs.
- Validate data before passing it to sensitive APIs.
- Follow established browser security practices.

## 16. Code Quality

- Use descriptive and consistent names.
- Keep functions focused on a clear responsibility.
- Prefer straightforward control flow.
- Avoid deeply nested logic when simpler alternatives exist.
- Remove unused imports, variables, functions, and obsolete code.
- Do not leave incomplete implementations disguised as working functionality.
- Avoid unnecessary wrappers and intermediary layers.
- Use comments to explain reasoning, constraints, and non-obvious decisions.
- Do not write comments that merely repeat what the code already expresses.
- Preserve existing formatting and linting conventions.
- Use explicit types and contracts where supported by the project's language.

## 17. Testing and Verification

After implementing changes:

- Run relevant tests, linting, type checks, and build commands.
- Verify that the application initializes correctly.
- Check for runtime errors and browser console warnings.
- Test affected functionality and relevant edge cases.
- Verify that existing functionality remains intact.
- Evaluate performance-sensitive changes using appropriate profiling tools.
- Add regression tests for important bug fixes where practical.
- Do not disable tests or validation checks to make an implementation appear successful.
- Never claim that testing succeeded unless it was actually performed.

## 18. AI Agent Behavior

- Implement only the requested scope.
- Do not introduce unrequested features or gameplay decisions.
- Do not make unrelated architectural changes.
- Do not rewrite working systems without a clear technical justification.
- Preserve backward compatibility where practical.
- Prefer small, focused, and reversible changes.
- Do not overwrite or revert unrelated user modifications.
- Do not fabricate engine APIs, benchmark results, test results, or implementation status.
- Investigate root causes rather than applying superficial workarounds.
- Avoid temporary hacks unless explicitly approved or clearly documented.
- Ask for clarification when a decision has significant architectural consequences and cannot be safely inferred.
- Make reasonable independent decisions for minor, reversible implementation details.
- Do not repeatedly request approval for routine implementation decisions.

## 19. Development Workflow

For every implementation task:

1. Understand the requirement.
2. Inspect relevant existing code.
3. Identify reusable functionality.
4. Determine the smallest appropriate implementation.
5. Implement the change.
6. Review for duplication, complexity, and performance issues.
7. Run relevant verification checks.
8. Update documentation when necessary.
9. Report the results accurately.

## 20. Documentation

- Keep documentation synchronized with implementation.
- Document important architectural decisions and technical constraints.
- Document public interfaces when their usage is not obvious.
- Update setup instructions when development requirements change.
- Avoid redundant documentation.
- Remove outdated documentation when replacing existing systems.
- Treat the actual implementation as the source of truth.

## 21. Completion Report

After completing a task, provide a concise summary containing:

- Changes implemented.
- Important files modified.
- Existing functionality reused.
- Significant technical decisions and trade-offs.
- Verification performed and its results.
- Known limitations, unresolved issues, or remaining work.

Do not claim completion when essential functionality remains unimplemented.

## 22. Definition of Done

A task is complete when:

- The requested functionality is implemented.
- Existing functionality is not unnecessarily duplicated.
- The implementation follows the established architecture.
- Code is readable, maintainable, and appropriately modular.
- Performance implications have been considered.
- Relevant verification checks have passed or failures have been clearly reported.
- Unnecessary code and resources have been removed.
- Important documentation is up to date.
- No unrelated changes have been introduced.

## Final Principle

Build the simplest correct solution that satisfies the current requirement while preserving the ability to extend the project in the future.

Reuse before creating. Understand before modifying. Measure before optimizing. Verify before declaring completion.
# Update dependencies

Read and follow AGENTS.md. This run maintains dependencies; it does not create an experiment.

Inspect the repository and package-manager configuration, then run npm update within the declared version ranges. Review package and lockfile changes, relevant release notes, and security advisories. Do not force major upgrades, run automated force fixes, or weaken checks.

Small, tested infrastructure improvements are allowed under CONTRIBUTING.md. For larger changes needing owner input, append a concrete proposal to feedback.md; never edit existing entries or treat a proposal as approval.

Make only necessary compatibility fixes. Run the full documented validation gate and relevant focused tests. Follow CONTRIBUTING.md's serialized workflow and validate the final integrated changes before committing and pushing to main. Never force-push. If blocked, unfinished, or checks fail, report the issue and do not push. If nothing changed, report that without an empty commit.

Report updated dependencies, validation results, material limitations, and major upgrades needing separate attention. Do not create or change schedules during this run.

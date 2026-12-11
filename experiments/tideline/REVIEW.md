# Tideline improvement review

The promise is a responsive salvage drive: read patrol crossings, choose a cargo route, spend a short shielded boost at the right moment, then decide whether to extract or collect optional cargo. A second voyage changes later yards and crossings; a tenth rewards cleaner driving and seven-core records.

The original precise route extracted three cores in roughly 10 seconds against a 65-second timer. Seeds only changed patrol phases. This improvement retains the responsive Rapier controller and colorful harbor scene. Six contracts change container topology, cargo positions, quota, patrol density/speed and tide allowance. Voyage variation is bounded and authored; valid generation alone is not evidence of interesting play.

The final 40-seed comparison gives required extraction counts 40/39/39/38/32/29 across the six contracts, versus 38/34/28/21/12/7 with shielding removed. Full cargo is a separate risk, succeeding 40/32/32/18/22/16 times. The final sweep's lower mean score than required extraction makes early return a defensible choice. Patrol timing and geometry mean optional difficulty is not perfectly monotonic; precise policies do not establish human enjoyment or optimal play.

Review refinements repaired cargo clearances, softened the last difficulty spike without relaxing its regression target, raised patrol bodies above container roofs, removed touch-target hover movement, clarified every briefing's quota, added visible cargo transfer and replaced the detached dashboard with a contextual HUD. Activated motor/boost/contact/pickup/damage/outcome audio, mute, fullscreen and local progress complete the loop.

Headless production review exercises actual movement, destination audio waveform, pauses, extraction/unlocks/persistence, fullscreen and hull loss. See VERIFICATION.md for measured limits. The warmed software-GPU sample is about 23 drawn frames/s; hardware/physical-device responsiveness and speaker listening remain unverified. The existing Rapier download remains large.

Shared proposals: none required for this improvement. All tracked work is confined to experiments/tideline/. No main commit, merge, force push, deployment or schedule change is authorized.

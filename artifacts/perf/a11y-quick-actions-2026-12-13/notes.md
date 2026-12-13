# a11y quick actions, slice 1 (2026-12-13)

Run: `next dev` on 127.0.0.1:3932, NEXT_DIST_DIR=.next-a11y, stores under E:\tmp\waysvg\a11y. Software GL (SwiftShader). Scripts in scripts/ (modes, keyboard, mask-video, fps, size, measure-strips).

- shots/: hd (1920x1080) and 4k (3840x2160), en and ar: 01 button closed, 02 panel open, 03 panel scrolled, mode-* each option applied. modes-all-full.json, modes-hd.json, modes-4k.json list them (the last two come from the text-max re-run after a CSS fix).
- keyboard.json: keyboard-only flow, en and ar, 0 focus leaks, 0 console errors.
- focus-mask-drag.webm, mask-video.json: handle drag, pointer follow, arrow keys.
- fps.json (off / mask with blur still / moving), fps-noblur.json (off vs mask without blur, 2 runs).
- size.json: gzip estimates, stub versus lazy.
- strips-*.png and measure-strips output: caption/scrubber versus zoom buttons after the fix (0 overlaps measured before the fix was applied: en/ar selected state overlapped; the fix puts the strip end 412 px (368 px under 1100 px) from the end edge while the details card is open, 148 px otherwise).
- Not run: touch screen, real GPU, NVDA/Narrator or the Orbit Reader, a 4K display at 200% scaling, a true off-state fps baseline from the previous commit.
- Stale: modes.log lines before the text-max re-run; strips shots were taken before the final CSS tweaks.

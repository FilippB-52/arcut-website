# Ar/Cut — landing page

Static marketing site for Ar/Cut, a tool that watches a full stream and returns
the moments worth posting, cut and formatted for every platform.

No build step and no dependencies: `index.html` plus `css/`, `js/` and `assets/`
is the whole deployable. GSAP and ScrollTrigger come off a CDN; the hero scene
is a local Unicorn Studio project.

## Local

    python3 serve.py            # http://localhost:8765

`serve.py` sends `no-store` and strips the conditional-request headers, so the
browser can never answer a reload from its own cache — the failure this exists
to prevent is a stale page that looks like a silently ignored edit.

`bust.py` stamps `?v=<timestamp>` on the local CSS, JS, scene JSON and image
URLs. Run it after changing an asset that keeps its filename.

## Asset scripts

`scripts/` holds the one-off image pipeline. Their inputs are the raw renders
and screenshots, which stay local and are not in this repo — the built results
in `assets/` are what the site loads.

- `swap_editor_logo.py` — replaces the generated wordmark in a UI render with
  the real logo, measuring each render rather than assuming its coordinates
- `build_hero_laptop.py` — bakes an app screenshot into the laptop mockup as a
  single image, so no CSS overlay can drift off the glass
- `recolor_app_shot.py` — remaps a screenshot from the product palette to the
  site's, and crops/resamples it to a target box
- `gen_aura.py` — the ambient glow behind the section headings

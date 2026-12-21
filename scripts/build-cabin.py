#!/usr/bin/env python3
"""Turns art/home.svg (the owner's room drawing) into the cabin theme's room art: spots (where tracker objects sit),
monitor screens, window sky, lamp glow and the live cat clock. Run: python3 scripts/build-cabin.py

Path numbers below are the order of <path> elements in art/home.svg (defs included). If the drawing is re-exported,
check them again: render the SVG and highlight a range to see which object it is."""
import re, os, json, math

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
svg = open(os.path.join(ROOT, 'art', 'home.svg')).read()
svg = re.sub(r'<metadata>.*?</metadata>\s*', '', svg, flags=re.S)

# ---------- 1. split into parts ----------
parts = re.split(r'(<path[^>]*?/>|<path[^>]*?>.*?</path>)', svg, flags=re.S)
pos = [j for j, p in enumerate(parts) if p.startswith('<path')]   # part index of path i
pre = {}; post = {}
def open_at(i, tag): pre.setdefault(pos[i], []).append(tag)
def after(i, tag): post.setdefault(pos[i], []).append(tag)

# ---------- 2. window: the glass shows the live sky ----------
GLASS = re.search(r'd="([^"]+)"', parts[pos[14]]).group(1)
parts[pos[14]] = f'<path id="winGlass" d="{GLASS}" fill="url(#skyWin)"/>'
after(14, '<g id="winSky" clip-path="url(#winClip)" pointer-events="none"></g>')

# ---------- 3. name frame on the left wall: the lettering becomes text the app fills with the owner's name ----------
for i in range(157, 171): parts[pos[i]] = ''
after(170, '<g id="nameplate" transform="matrix(1 -0.5774 0 1 59 184.5)" pointer-events="none"></g>')

# ---------- 4. spots ----------
# Each spot is a place in the room where a tracker's object can sit (see src/room/themes/cabin.ts).
#   hot:    the path ranges you can hover and click (furniture included)
#   native: the object the art draws there; hidden when another tracker takes the spot
# An empty <g class="alt"> is left after the last hot range. The app draws other trackers' objects into it.
SPOTS = [
    # spot id       hot ranges                              native ranges
    ('wall-left',  [(610, 636)],                           [(610, 636)]),                 # planner calendar
    ('wall-shelf', [(179, 246)],                           [(186, 246)]),                 # books on the floating shelf
    ('frame-a',    [(137, 143)],                           [(141, 143)]),                 # yellow print (decor when empty)
    ('frame-b',    [(171, 178)],                           [(175, 177)]),                 # pink print (decor when empty)
    ('table',      [(646, 719)],                           [(689, 719)]),                 # armchair + pouf, notebook on top
    ('rug',        [(604, 609)],                           [(604, 609)]),                 # prayer mat
    ('rug-book',   [(838, 844)],                           [(838, 844)]),                 # Quran on its stand
    ('cube-shelf', [(22, 136), (725, 837), (869, 877)],    [(23, 136), (725, 837)]),      # window seat: yarn + crochet
]
FIXED = [('gift', [(637, 644)])]                                                         # always-on: Surprise me

close_inner = {}; close_outer = {}; alt_at = {}
for sid, hot, native in SPOTS:
    for a, b in hot:
        open_at(a, f'<g class="spot" data-spot="{sid}">')
        close_outer.setdefault(pos[b], []).append('</g>')
    for a, b in native:
        open_at(a, f'<g class="native" data-spot="{sid}">')
        close_inner.setdefault(pos[b], []).append('</g>')
    alt_at[pos[hot[-1][1]]] = f'<g class="alt" data-spot="{sid}"></g>'
for sid, hot in FIXED:
    for a, b in hot:
        open_at(a, f'<g class="spot fixed" data-spot="{sid}">')
        close_outer.setdefault(pos[b], []).append('</g>')
# Empty slots: no drawn object yet. A tracker placed here shows as a generic prop until the owner draws one.
for i, sid in [(719, 'floor-front')]:
    after(i, f'<g class="spot" data-spot="{sid}"><g class="alt" data-spot="{sid}"></g></g>')

# ---------- 4a. floor lamps: tap to switch on or off (src/components/Room.tsx). Each wraps its base, shade and pole. ----------
# The poles are thin, so each lamp also gets an invisible strip to tap (kept clear of the armchair and the desk).
after(719, '<g class="lamp" data-lamp="l" role="button" tabindex="0" aria-label="Floor lamp by the armchair">'
           '<rect class="lamp-hit" x="44" y="222" width="28" height="120" fill="transparent"/>')
after(721, '</g><g class="lamp" data-lamp="r" role="button" tabindex="0" aria-label="Floor lamp by the desk">'
           '<rect class="lamp-hit" x="402" y="203" width="34" height="114" fill="transparent"/>')
post.setdefault(pos[723], []).insert(0, '</g>')

# ---------- 4b. drawn props: the owner's objects for the slots (art/props/*.svg) ----------
def prop_art(name, tf, colours={}):
    src = open(os.path.join(ROOT, 'art', 'props', f'{name}.svg')).read()
    body = re.sub(r'^.*?<svg[^>]*>|</svg>\s*$', '', src, flags=re.S).strip()
    body = re.sub(r'#[0-9A-Fa-f]{6}\b', lambda m: colours.get(m.group(0).upper(), m.group(0)), body)
    return f'<g transform="{tf}">{body}</g>'
# Fitness & water in front of the right lamp (where the owner placed it): a crate with two water bottles and a dumbbell.
# The crate is warmed to wood tones so it sits with the room's palette; the water and dumbbell keep their colours.
FIT = prop_art('fitness', 'translate(410 302)', {
    '#7E73E5': '#D9A877', '#6274E5': '#B5824F', '#9F8DE5': '#C99566', '#4A58AC': '#8A5A35',
    '#FAB02B': '#C98A3A', '#465EFD': '#D2692A'})
after(723, '<g class="spot" data-spot="floor-lamp"><g class="native" data-spot="floor-lamp">' + FIT +
      '</g><g class="alt" data-spot="floor-lamp"></g></g>')
# Hobbies' idea jar on top of the drawers, beside the tulips. Opens the Idea jar tab.
JAR = prop_art('idea-jar', 'translate(270 156) scale(0.08156)')   # where the owner placed it
after(255, '<g class="spot" data-spot="drawers"><rect class="spot-hit" x="264" y="150" width="24" height="27" fill="transparent"/>'
      '<g class="native" data-spot="drawers">' + JAR +
      '</g><g class="alt" data-spot="drawers"></g></g>')
open_at(859, '<g class="sway">'); close_outer.setdefault(pos[868], []).append('</g>')   # tulips on the drawers

# ---------- 5. screens ----------
# The three desk monitors are spots too. Their picture is drawn by the app (src/room/props.ts) in a 100x60 box.
def screen(sid, tl, w, h):
    a, b = w[0] / 100, w[1] / 100
    c, d = h[0] / 60, h[1] / 60
    m = f'matrix({a:.5f} {b:.5f} {c:.5f} {d:.5f} {tl[0]} {tl[1]})'
    return (f'<g class="spot screen" data-spot="{sid}"><g transform="{m}">'
            f'<rect class="scr-bg" width="100" height="60" fill="#2A1C14"/>'
            f'<g class="scr-ui alt" data-spot="{sid}"></g>'
            f'<rect class="scr-glare" width="100" height="60" fill="url(#glare)"/></g></g>')

# right (287) drawn first, then middle (292), then left (295)
after(287, screen('screen-right', (367.536, 209.004), (20.921, 24.228), (0, 21.534)))
after(292, screen('screen-mid', (331.651, 188.66), (33.155, 19.14), (0, 21.534)))
after(295, screen('screen-left', (283.429, 179.703), (45.287, 7.004), (0, 21.534)))

# ---------- 6. the cat clock (focus timer) on the right wall ----------
# Paths 3-10 are the clock; 6 and 7 are its drawn hands, replaced by live ones. The face is an ellipse centred at
# (440.254, 185.13), rx 7.5, ry 9.64, turned 10.49°.
parts[pos[6]] = ''; parts[pos[7]] = ''
open_at(3, '<g class="spot fixed clock" data-spot="clock">')
FACE_T = 'rotate(10.4915 440.254 185.13) translate(440.254 185.13) scale(1 1.2854)'
hands = (
  f'<g transform="{FACE_T}"><path id="ckWedge" d="" fill="#E07A35" opacity=".85"/></g>'
  f'<g transform="{FACE_T}" stroke-linecap="round">'
  '<g fill="#8A5A3A">' + ''.join(f'<circle cx="{6.1*math.sin(i*math.pi/6):.2f}" cy="{-6.1*math.cos(i*math.pi/6):.2f}" r="{0.42 if i%3==0 else 0.22}"/>' for i in range(12)) + '</g>'
  '<line id="ckHour" x1="0" y1="0" x2="0" y2="-3.4" stroke="#3A2316" stroke-width=".85"/>'
  '<line id="ckMin" x1="0" y1="0" x2="0" y2="-5.1" stroke="#3A2316" stroke-width=".6"/>'
  '<line id="ckSec" x1="0" y1="1.2" x2="0" y2="-5.4" stroke="#D2692A" stroke-width=".3"/>'
  '<circle r=".7" fill="#3A2316"/></g>')
close_outer.setdefault(pos[10], []).append(hands + '</g>')

# ---------- 7. assemble ----------
out = []
for j, p in enumerate(parts):
    out.extend(pre.get(j, [])); out.append(p)
    out.extend(close_inner.get(j, [])); out.append(alt_at.get(j, '')); out.extend(close_outer.get(j, []))
    out.extend(post.get(j, []))
svg = ''.join(out)

ROOM = 'M26.65 153.7L250.15 24.66L473.65 153.7V336.6L250.15 465.65L26.65 336.6Z'
extra_defs = f'''
<linearGradient id="skyWin" x1="0" y1="0" x2="0" y2="1">
  <stop id="swTop" offset="0" stop-color="#9fc9e0"/><stop id="swBot" offset="1" stop-color="#f6ead2"/></linearGradient>
<clipPath id="winClip"><path d="{GLASS}"/></clipPath>
<clipPath id="roomClip"><path d="{ROOM}"/></clipPath>
<linearGradient id="glare" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="lampGlow"><stop offset="0" stop-color="#FFC877" stop-opacity=".95"/><stop offset=".45" stop-color="#FF9F45" stop-opacity=".35"/><stop offset="1" stop-color="#FF9F45" stop-opacity="0"/></radialGradient>
<radialGradient id="screenGlow"><stop offset="0" stop-color="#FFD9A0" stop-opacity=".8"/><stop offset="1" stop-color="#FFD9A0" stop-opacity="0"/></radialGradient>
<filter id="grain" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/>
  <feColorMatrix values="0 0 0 0 .35  0 0 0 0 .22  0 0 0 0 .12  0 0 0 .55 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
'''
overlays = f'''
<g id="lightLayer" pointer-events="none">
  <path d="{ROOM}" fill="#000" filter="url(#grain)" style="opacity:.07;mix-blend-mode:multiply"/>
  <path id="tint" d="{ROOM}" fill="#2A1D3A" style="mix-blend-mode:multiply" opacity="0"/>
  <g id="lamps" style="mix-blend-mode:screen" clip-path="url(#roomClip)">
    <g id="glowL" class="glow"><ellipse cx="67" cy="250" rx="46" ry="40" fill="url(#lampGlow)"/>
    <ellipse cx="66" cy="332" rx="60" ry="26" fill="url(#lampGlow)" opacity=".6"/></g>
    <g id="glowR" class="glow"><ellipse cx="413" cy="230" rx="42" ry="38" fill="url(#lampGlow)"/>
    <ellipse cx="415" cy="314" rx="55" ry="24" fill="url(#lampGlow)" opacity=".55"/></g>
    <ellipse id="screenGlowE" cx="336" cy="214" rx="60" ry="36" fill="url(#screenGlow)" opacity=".7"/>
    <ellipse cx="172" cy="150" rx="45" ry="45" fill="url(#lampGlow)" opacity="0" id="winGlow"/>
  </g>
</g>
<g id="sparkles" pointer-events="none"></g>
'''
svg = svg.replace('<defs>', '<defs>' + extra_defs, 1)
svg = svg.replace('</svg>', overlays + '</svg>')
svg = re.sub(r'<svg width="500" height="500" viewBox="0 0 500 500"[^>]*>',
             '<svg id="room" viewBox="22 20 456 450" role="img" aria-label="Your cozy room" fill="none" '
             'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">', svg, count=1)

out = os.path.join(ROOT, 'src', 'room', 'themes', 'cabin.art.ts')
open(out, 'w').write('// Generated by scripts/build-cabin.py from art/home.svg. Do not edit by hand.\nexport const CABIN_ART = ' + json.dumps(svg, ensure_ascii=False) + ';\n')
print('wrote', out, len(svg))

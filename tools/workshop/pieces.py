"""What the workshop makes. Sizes are CSS pixels."""
def make(b):
    P = {}
    P['trail-endless'] = b.trail('trail-endless', 'Endless', 372, 104, 11, 'aurora.jpg', (.60, .20), 1.05, 46, 'display', 1.25)
    P['trail-daily'] = b.trail('trail-daily', 'Daily', 372, 72, 23, 'day.jpg', (.40, .30), 1.25, 32, 'display', .95)
    P['trail-zen'] = b.trail('trail-zen', 'Zen', 372, 72, 31, 'dusk.jpg', (.44, .36), 1.15, 32, 'display', 1.05)
    P['trail-park'] = b.trail('trail-park', 'Tricks', 372, 72, 47, 'golden.jpg', (.42, .30), 1.35, 32, 'display', 1.0)
    P['plank-fire'] = b.plank('plank-fire', 250, 56, 5, 'fire', 'pine', 'Back to the lodge')
    P['plank-dark'] = b.plank('plank-dark', 250, 56, 6, 'fire', 'dark', 'Keep riding')
    P['plank-sky'] = b.plank('plank-sky', 250, 56, 7, 'sky', 'pine', 'Start a new run')
    P['plank-log-sky'] = b.plank('plank-log-sky', 250, 72, 8, 'sky', 'log', '1,284 m', size=40)
    return P

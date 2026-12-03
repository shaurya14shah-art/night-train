"""Draws the keepsake sketch for a quest and drops it into content/quests.json. Only the sketch is touched; the words are written by hand."""
import json, re, sys, runpy, pathlib
import numpy as np
sys.argv = ["x", "--png", "/dev/null"]
ns = runpy.run_path(str(pathlib.Path(__file__).with_name("make_sightings.py")))
Art, edge, hatch, hills = ns["Art"], ns["edge"], ns["hatch"], ns["hills"]


def bench():
    """Two people on a platform bench, seen from behind, and a great deal of sky."""
    A = Art(112, 76)
    back = A.box(34, 44, 80, 47) | A.box(34, 50, 80, 53); legs = A.box(37, 42, 38, 66) | A.box(76, 42, 77, 66)
    for cx, hat in ((47, 0), (64, 1)):
        body = (A.Y >= 35) & (A.Y <= 57) & (np.abs(A.X - cx) <= 4.5 + np.sqrt(np.clip(A.Y - 35, 0, 9)) * 1.5); head = A.ell(cx + (1 if not hat else -1.4), 29, 4.6, 5.4)
        A.put(body, "s"); A.put(edge(body), "#"); A.put(body & (np.mod(A.X + A.Y, 5) < 1), "+"); A.put(head, "s"); A.put(edge(head), "#")
        if hat: h = A.ell(cx - 1.4, 25.5, 8.4, 2.2) | A.box(cx - 5.6, 19, cx + 2.8, 25); A.put(h, "s"); A.put(edge(h), "#"); A.put(A.box(cx - 5, 22, cx + 2, 23), "*")
        else: A.put(A.ell(cx + 1, 25.5, 4.8, 3.6) & (A.Y < 27), "+")
    A.put(back | legs, "s"); A.put(edge(back) | edge(legs), "#")
    A.put(A.box(98, 24, 99, 66), "#"); A.put(A.box(95, 16, 102, 24), "s"); A.put(edge(A.box(95, 16, 102, 24)), "#"); A.put(A.box(97, 18, 100, 22), "*")
    A.put(A.box(3, 67, 108, 67), "#"); hatch(A, A.Y > 69, 6, -1); hills(A, 50, 5, .06, 1.2)
    r = np.random.default_rng(9)
    for _ in range(22): x, y = r.integers(4, 92), r.integers(3, 32); A.put(((np.abs(A.X - x) + np.abs(A.Y - y)) < (2 if r.random() < .3 else 1)) & (A.a == "."), "+")
    return A.rows()


p = pathlib.Path("content/quests.json"); s = p.read_text(); rows = ",\n".join("        " + json.dumps(r) for r in bench())
p.write_text(re.sub(r'"sketch": \[[^\]]*\]', lambda _: '"sketch": [\n' + rows + "\n      ]", s, count=1))

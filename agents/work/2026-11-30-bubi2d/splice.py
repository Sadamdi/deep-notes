"""Replaces the Bubi rig (buildBubi, wobble, apply) in Bubi3D.tsx with the version matched to the 2D mascot."""
import pathlib

HERE = pathlib.Path(__file__).parent
target = (next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".git").exists()) / "frontend/src/components/shared/Bubi3D.tsx")
s = target.read_text(encoding="utf-8")
start = s.index("type Rig = ReturnType<typeof buildBubi>;")
end = s.index("type Bubi3DProps")
s = s[:start] + (HERE / "rig.ts.txt").read_text(encoding="utf-8") + s[end:]
s = s.replace('import * as THREE from "three";\n', 'import * as THREE from "three";\nimport { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";\n', 1)
s = s.replace("    const rig = buildBubi();\n    scene.add(rig.root);", "    const rig = buildBubi();\n    // this view drives the blink itself\n    rig.autoBlink = false;\n    scene.add(rig.root);")
s = s.replace("      rig.smile.rotation.z = face.smile >= 0 ? Math.PI : 0;", "      rig.cheeks = Math.max(0, face.smile - 0.6) * 2.2;\n      rig.smile.rotation.z = face.smile >= 0 ? Math.PI : 0;")
# unused colours of the old rig
for name in ("IRIS", "BEAK", "INK"):
    s = "\n".join(line for line in s.split("\n") if not line.startswith(f"const {name} = "))
target.write_text(s, encoding="utf-8")
print("spliced")

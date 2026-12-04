#!/usr/bin/env python3
"""
Voxel Concrete Generator
A dependency-free Tkinter utility for adding stylized procedural colour variation
to MagicaVoxel .vox files. Original files are never overwritten automatically.

Supported input: MagicaVoxel VOX files containing SIZE, XYZI and RGBA chunks.
Unknown chunks are preserved.
"""

import math
import random
import struct
import tkinter as tk
import os
from tkinter import ttk, filedialog, messagebox, colorchooser
from collections import Counter

APP_TITLE = "Voxel Concrete Generator"
VOX_HEADER = b"VOX "
DEFAULTS = {"blobs": 49, "streaks": 23, "spots": 15, "strength": 38, "seed": 1242, "threshold": 45}


def read_u32(data, offset):
    return struct.unpack_from("<I", data, offset)[0]


def pack_chunk(chunk_id, content, children=b""):
    return chunk_id + struct.pack("<II", len(content), len(children)) + content + children


def parse_vox(data):
    if len(data) < 20 or data[:4] != VOX_HEADER:
        raise ValueError("This is not a valid MagicaVoxel .vox file.")
    version = read_u32(data, 4)
    if data[8:12] != b"MAIN":
        raise ValueError("The file does not contain a valid MAIN chunk.")

    main_content_size = read_u32(data, 12)
    main_children_size = read_u32(data, 16)
    start = 20 + main_content_size
    end = start + main_children_size
    if end > len(data):
        raise ValueError("The VOX file appears to be truncated.")

    chunks = []
    pos = start
    while pos < end:
        if pos + 12 > end:
            raise ValueError("Invalid chunk header in VOX file.")
        cid = data[pos:pos + 4]
        content_size = read_u32(data, pos + 4)
        children_size = read_u32(data, pos + 8)
        chunk_end = pos + 12 + content_size + children_size
        if chunk_end > end:
            raise ValueError("Invalid chunk size in VOX file.")
        content = data[pos + 12:pos + 12 + content_size]
        children = data[pos + 12 + content_size:chunk_end]
        chunks.append({"id": cid, "content": content, "children": children})
        pos = chunk_end

    palette = None
    size_pending = None
    models = []
    for ch in chunks:
        if ch["id"] == b"RGBA":
            if len(ch["content"]) < 1024:
                raise ValueError("The RGBA palette chunk is incomplete.")
            palette = [tuple(ch["content"][i:i + 4]) for i in range(0, 1024, 4)]
        elif ch["id"] == b"SIZE":
            if len(ch["content"]) >= 12:
                size_pending = struct.unpack_from("<III", ch["content"], 0)
        elif ch["id"] == b"XYZI":
            if len(ch["content"]) < 4:
                raise ValueError("An XYZI voxel chunk is incomplete.")
            count = read_u32(ch["content"], 0)
            expected = 4 + count * 4
            if len(ch["content"]) < expected:
                raise ValueError("An XYZI voxel list is truncated.")
            voxels = []
            for i in range(count):
                x, y, z, color = struct.unpack_from("BBBB", ch["content"], 4 + i * 4)
                voxels.append([x, y, z, color])
            models.append({"size": size_pending, "voxels": voxels})
            size_pending = None

    if not models:
        raise ValueError("No voxel models (SIZE/XYZI chunks) were found.")
    if palette is None:
        raise ValueError("This file has no RGBA palette chunk. Please re-export it from MagicaVoxel with its palette.")
    return version, chunks, models, palette


def encode_vox(version, chunks, models, palette):
    model_i = 0
    rebuilt = []
    palette_bytes = b"".join(bytes(c) for c in palette[:256])
    if len(palette_bytes) != 1024:
        raise ValueError("Internal palette error.")
    palette_written = False

    for ch in chunks:
        cid = ch["id"]
        content = ch["content"]
        if cid == b"XYZI":
            model = models[model_i]
            model_i += 1
            voxels = model["voxels"]
            content = struct.pack("<I", len(voxels)) + b"".join(
                struct.pack("<BBBB", *v) for v in voxels
            )
        elif cid == b"RGBA":
            content = palette_bytes
            palette_written = True
        rebuilt.append(pack_chunk(cid, content, ch["children"]))

    if not palette_written:
        rebuilt.append(pack_chunk(b"RGBA", palette_bytes))

    children = b"".join(rebuilt)
    return VOX_HEADER + struct.pack("<I", version) + pack_chunk(b"MAIN", b"", children)


def smooth(t):
    return t * t * (3.0 - 2.0 * t)


def hash_noise(ix, iy, iz, seed):
    n = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    n ^= n >> 16
    return n / 4294967295.0


def value_noise(x, y, z, scale, seed):
    x /= scale
    y /= scale
    z /= scale
    x0, y0, z0 = math.floor(x), math.floor(y), math.floor(z)
    tx, ty, tz = smooth(x - x0), smooth(y - y0), smooth(z - z0)

    def lerp(a, b, t):
        return a + (b - a) * t

    c000 = hash_noise(x0, y0, z0, seed)
    c100 = hash_noise(x0 + 1, y0, z0, seed)
    c010 = hash_noise(x0, y0 + 1, z0, seed)
    c110 = hash_noise(x0 + 1, y0 + 1, z0, seed)
    c001 = hash_noise(x0, y0, z0 + 1, seed)
    c101 = hash_noise(x0 + 1, y0, z0 + 1, seed)
    c011 = hash_noise(x0, y0 + 1, z0 + 1, seed)
    c111 = hash_noise(x0 + 1, y0 + 1, z0 + 1, seed)

    a = lerp(lerp(c000, c100, tx), lerp(c010, c110, tx), ty)
    b = lerp(lerp(c001, c101, tx), lerp(c011, c111, tx), ty)
    return lerp(a, b, tz) * 2.0 - 1.0


def generate_variation(models, palette, target_index, threshold, blobs, streaks, spots, strength, seed, progress=None, output_color=None):
    used = {v[3] for m in models for v in m["voxels"] if v[3] != 0}
    free_indices = [i for i in range(1, 256) if i not in used]
    if not free_indices:
        raise ValueError(
            "There are no unused palette slots in this model.\n\n"
            "This generator preserves every currently used colour. Try removing unused "
            "colour variations from the model or simplifying its palette in MagicaVoxel."
        )

    base = tuple(output_color) + (255,) if output_color is not None else palette[target_index - 1]
    # Use up to nine discrete shades, constrained by available palette slots.
    shade_count = min(9, len(free_indices))
    shade_indices = free_indices[:shade_count]
    output_palette = list(palette)

    strength = max(0.0, min(100.0, strength)) / 100.0
    # Teardown-like restrained contrast: 38% produces roughly +/- 18 RGB levels.
    max_delta = 48.0 * strength
    # Symmetric bins avoid an overall brightening/darkening bias.
    if shade_count == 1:
        levels = [0.0]
    else:
        levels = [-1.0 + 2.0 * i / (shade_count - 1) for i in range(shade_count)]

    for idx, level in zip(shade_indices, levels):
        delta = level * max_delta
        output_palette[idx - 1] = tuple(
            max(0, min(255, int(round(base[c] + delta)))) for c in range(3)
        ) + (255,)

    # Target material matching is based on RGB distance from the chosen palette swatch.
    target_rgb = base[:3]
    threshold = max(0.0, float(threshold))
    threshold_sq = threshold * threshold
    total_voxels = sum(len(m["voxels"]) for m in models)
    changed = 0
    considered = 0

    # Determine model extents for scale-relative patterns.
    for mi, model in enumerate(models):
        voxels = model["voxels"]
        if not voxels:
            continue
        xs = [v[0] for v in voxels]
        ys = [v[1] for v in voxels]
        zs = [v[2] for v in voxels]
        min_x, min_y, min_z = min(xs), min(ys), min(zs)
        max_x, max_y, max_z = max(xs), max(ys), max(zs)

        for vi, voxel in enumerate(voxels):
            x, y, z, color = voxel
            if color == 0:
                continue
            rgb = palette[color - 1][:3]
            dist_sq = sum((rgb[c] - target_rgb[c]) ** 2 for c in range(3))
            if dist_sq > threshold_sq:
                continue
            considered += 1

            # Broad cloudy variation.
            blob_n = value_noise(x + mi * 19, y + mi * 37, z + mi * 53, 5.5, seed + 11)
            blob_term = blob_n * (blobs / 100.0) * 0.72

            # MagicaVoxel convention is Z-up: streaks run vertically along Z.
            # The noise varies mostly across X/Y, with a little Z variation.
            streak_field = value_noise(x + mi * 13, y + mi * 29, 0, 2.8, seed + 71)
            streak_detail = value_noise(x + mi * 13, y + mi * 29, z, 10.0, seed + 73)
            streak_mask = max(0.0, (streak_field - 0.18) / 0.82)
            streak_term = -streak_mask * (0.35 + 0.65 * abs(streak_detail)) * (streaks / 100.0) * 0.9

            # Sparse, clustered spots.
            spot_n = value_noise(x + mi * 47, y + mi * 61, z + mi * 83, 2.0, seed + 131)
            spot_mask = max(0.0, (spot_n - 0.52) / 0.48)
            spot_term = (spot_mask - 0.22) * (spots / 100.0) * 0.65

            combined = max(-1.0, min(1.0, blob_term + streak_term + spot_term))
            # Slightly preserve existing shade variation rather than flattening everything.
            original_luma = (rgb[0] + rgb[1] + rgb[2]) / 3.0
            base_luma = sum(target_rgb) / 3.0
            inherited = max(-0.15, min(0.15, (original_luma - base_luma) / 90.0))
            value = max(-1.0, min(1.0, combined + inherited))
            shade_pos = (value + 1.0) * 0.5 * (shade_count - 1)
            shade = max(0, min(shade_count - 1, int(round(shade_pos))))
            voxel[3] = shade_indices[shade]
            changed += 1

        if progress:
            progress(mi + 1, len(models))

    if changed == 0:
        raise ValueError(
            "No voxels matched the selected concrete colour.\n"
            "Choose a different palette colour or increase the colour-match threshold."
        )
    return output_palette, changed, considered, shade_count


class VoxelConcreteApp:
    def __init__(self, root):
        self.root = root
        self.root.title(APP_TITLE)
        self.root.geometry("760x760")
        self.root.minsize(680, 650)
        self.file_path = None
        self.models = None
        self.chunks = None
        self.palette = None
        self.version = None
        self.palette_items = []
        self.output_color = None
        self._build_ui()

    def _build_ui(self):
        outer = ttk.Frame(self.root, padding=14)
        outer.pack(fill="both", expand=True)

        title = ttk.Label(outer, text="Voxel Concrete Generator", font=("Segoe UI", 18, "bold"))
        title.pack(anchor="w")
        ttk.Label(
            outer,
            text="Add restrained, Teardown-inspired colour variation to MagicaVoxel .vox models.",
            wraplength=700
        ).pack(anchor="w", pady=(2, 12))

        file_frame = ttk.LabelFrame(outer, text="1. Model", padding=10)
        file_frame.pack(fill="x", pady=(0, 10))
        row = ttk.Frame(file_frame)
        row.pack(fill="x")
        ttk.Button(row, text="Open .vox file…", command=self.open_file).pack(side="left")
        self.file_label = ttk.Label(row, text="No file loaded", wraplength=540)
        self.file_label.pack(side="left", padx=10, fill="x", expand=True)
        self.model_info = ttk.Label(file_frame, text="Open a MagicaVoxel model to begin.")
        self.model_info.pack(anchor="w", pady=(8, 0))

        material = ttk.LabelFrame(outer, text="2. Select concrete colour", padding=10)
        material.pack(fill="x", pady=(0, 10))
        matrow = ttk.Frame(material)
        matrow.pack(fill="x")
        ttk.Label(matrow, text="Source material:").pack(side="left")
        self.color_combo = ttk.Combobox(matrow, state="readonly", width=34)
        self.color_combo.pack(side="left", padx=8)
        self.color_combo.bind("<<ComboboxSelected>>", self._palette_selected)
        self.swatch = tk.Canvas(matrow, width=38, height=26, highlightthickness=1, highlightbackground="#777")
        self.swatch.pack(side="left", padx=4)
        ttk.Button(matrow, text="Choose new output colour…", command=self._choose_output_color).pack(side="left", padx=(8, 0))
        self.output_label = ttk.Label(material, text="Output colour: same as selected source material")
        self.output_label.pack(anchor="w", pady=(6, 0))
        ttk.Label(matrow, text="Match threshold:").pack(side="left", padx=(18, 4))
        self.threshold = tk.IntVar(value=DEFAULTS["threshold"])
        ttk.Spinbox(matrow, from_=0, to=180, textvariable=self.threshold, width=5).pack(side="left")
        ttk.Label(material, text="Select a representative grey. Nearby palette shades are included using the RGB threshold.").pack(anchor="w", pady=(7, 0))

        settings = ttk.LabelFrame(outer, text="3. Procedural pattern", padding=10)
        settings.pack(fill="x", pady=(0, 10))
        self.vars = {}
        self.value_labels = {}
        for key, label in [
            ("blobs", "Large irregular blobs"),
            ("streaks", "Vertical weathering streaks"),
            ("spots", "Small scattered spots"),
            ("strength", "Variation strength"),
        ]:
            line = ttk.Frame(settings)
            line.pack(fill="x", pady=3)
            ttk.Label(line, text=label, width=28).pack(side="left")
            var = tk.IntVar(value=DEFAULTS[key])
            self.vars[key] = var
            scale = ttk.Scale(line, from_=0, to=100, orient="horizontal",
                              command=lambda val, k=key: self._scale_changed(k, val))
            scale.set(DEFAULTS[key])
            scale.pack(side="left", fill="x", expand=True, padx=8)
            val_label = ttk.Label(line, text=f"{DEFAULTS[key]}%", width=5, anchor="e")
            val_label.pack(side="right")
            self.value_labels[key] = val_label

        seedrow = ttk.Frame(settings)
        seedrow.pack(fill="x", pady=(8, 0))
        ttk.Label(seedrow, text="Random seed:", width=28).pack(side="left")
        self.seed = tk.IntVar(value=DEFAULTS["seed"])
        ttk.Entry(seedrow, textvariable=self.seed, width=12).pack(side="left")
        ttk.Label(seedrow, text="Same seed + same settings = same result.").pack(side="left", padx=10)

        actions = ttk.LabelFrame(outer, text="4. Generate and export", padding=10)
        actions.pack(fill="x", pady=(0, 10))
        ttk.Label(
            actions,
            text="The tool creates a new .vox file. Your original model is not overwritten.",
            wraplength=680
        ).pack(anchor="w")
        self.generate_button = ttk.Button(actions, text="Generate variation and export…", command=self.generate)
        self.generate_button.pack(anchor="w", pady=(9, 0))
        self.status = ttk.Label(outer, text="Ready.", wraplength=700)
        self.status.pack(anchor="w", pady=(4, 0))

        note = ttk.Label(
            outer,
            text="Notes: MagicaVoxel palette colours are limited to 256 entries. The tool uses currently unused palette slots and preserves all colours already used by the model. Streaks assume MagicaVoxel's usual Z-up orientation.",
            wraplength=700,
            foreground="#666666"
        )
        note.pack(anchor="w", side="bottom", pady=(12, 0))

    def _scale_changed(self, key, value):
        n = int(float(value))
        self.vars[key].set(n)
        self.value_labels[key].configure(text=f"{n}%")

    def open_file(self):
        path = filedialog.askopenfilename(
            title="Open MagicaVoxel model",
            filetypes=[("MagicaVoxel files", "*.vox"), ("All files", "*.*")]
        )
        if not path:
            return
        try:
            with open(path, "rb") as f:
                data = f.read()
            version, chunks, models, palette = parse_vox(data)
            self.file_path = path
            self.version, self.chunks, self.models, self.palette = version, chunks, models, palette
            self.file_label.configure(text=os.path.basename(path))
            voxel_count = sum(len(m["voxels"]) for m in models)
            self.model_info.configure(
                text=f"{len(models)} model(s) • {voxel_count:,} voxels • MagicaVoxel version {version}"
            )
            self._populate_palette()
            self.status.configure(text="Loaded. Choose a grey palette colour, then generate.")
        except Exception as exc:
            messagebox.showerror("Could not open VOX file", str(exc))

    def _populate_palette(self):
        counts = Counter(v[3] for m in self.models for v in m["voxels"] if v[3] != 0)
        items = []
        for idx in range(1, 256):
            r, g, b, a = self.palette[idx - 1]
            # Show every palette entry, including unused entries, so the selector
            # remains usable even when the model uses only one white material.
            usage = f"{counts[idx]:,} voxels" if counts[idx] else "unused"
            label = f"Index {idx:3d}  #{r:02X}{g:02X}{b:02X}  ({usage})"
            items.append((label, idx))
        self.palette_items = items
        self.color_combo["values"] = [x[0] for x in items]
        if not items:
            return
        # Default to the most-used neutral grey, otherwise most-used colour.
        # Only consider colours actually used by voxels when choosing the default.
        # Unused palette entries are listed for reference, but must never be auto-selected.
        used_items = [(label, idx) for label, idx in items if counts[idx] > 0]
        gray_candidates = []
        for label, idx in used_items:
            r, g, b, _ = self.palette[idx - 1]
            if max(r, g, b) - min(r, g, b) <= 35:
                gray_candidates.append((counts[idx], idx))
        chosen = max(gray_candidates)[1] if gray_candidates else max((counts[idx], idx) for _, idx in used_items)[1]
        chosen_pos = next(i for i, (_, idx) in enumerate(items) if idx == chosen)
        self.color_combo.current(chosen_pos)
        self._update_swatch(chosen)

    def _palette_selected(self, _event=None):
        pos = self.color_combo.current()
        if 0 <= pos < len(self.palette_items):
            idx = self.palette_items[pos][1]
            self._update_swatch(idx)
            if self.output_color is None:
                self.output_label.configure(text="Output colour: same as selected source material")

    def _choose_output_color(self):
        initial = self.output_color
        if initial is None:
            pos = self.color_combo.current()
            if 0 <= pos < len(self.palette_items):
                initial = self.palette[self.palette_items[pos][1] - 1][:3]
            else:
                initial = (190, 190, 190)
        result = colorchooser.askcolor(
            color="#%02x%02x%02x" % tuple(initial),
            title="Choose generated concrete base colour",
            parent=self.root
        )
        if result and result[0]:
            self.output_color = tuple(int(round(c)) for c in result[0])
            r, g, b = self.output_color
            self.output_label.configure(text=f"Output colour: #{r:02X}{g:02X}{b:02X}")
            self.swatch.delete("all")
            self.swatch.create_rectangle(1, 1, 37, 25, fill=f"#{r:02x}{g:02x}{b:02x}", outline="")

    def _update_swatch(self, idx):
        r, g, b, _ = self.palette[idx - 1]
        self.swatch.delete("all")
        self.swatch.create_rectangle(1, 1, 37, 25, fill=f"#{r:02x}{g:02x}{b:02x}", outline="")

    def generate(self):
        if not self.models:
            messagebox.showinfo("Open a model first", "Open a MagicaVoxel .vox file before generating.")
            return
        pos = self.color_combo.current()
        if pos < 0:
            messagebox.showinfo("Choose a colour", "Select a palette colour first.")
            return
        target_idx = self.palette_items[pos][1]
        try:
            settings = {k: self.vars[k].get() for k in self.vars}
            seed = int(self.seed.get())
            threshold = int(self.threshold.get())
        except Exception:
            messagebox.showerror("Invalid settings", "Check that the seed and threshold are whole numbers.")
            return

        self.status.configure(text="Generating colour variation…")
        self.root.update_idletasks()
        # Work on a deep copy so repeated exports always start from the original model.
        import copy
        working_models = copy.deepcopy(self.models)
        try:
            new_palette, changed, considered, shade_count = generate_variation(
                working_models, list(self.palette), target_idx, threshold,
                settings["blobs"], settings["streaks"], settings["spots"],
                settings["strength"], seed, output_color=self.output_color
            )
            out_data = encode_vox(self.version, self.chunks, working_models, new_palette)
        except Exception as exc:
            self.status.configure(text="Generation failed.")
            messagebox.showerror("Generation failed", str(exc))
            return

        stem = os.path.splitext(os.path.basename(self.file_path))[0]
        suggested = f"{stem}_concrete.vox"
        out_path = filedialog.asksaveasfilename(
            title="Save generated VOX model",
            defaultextension=".vox",
            initialfile=suggested,
            filetypes=[("MagicaVoxel files", "*.vox")]
        )
        if not out_path:
            self.status.configure(text="Export cancelled. Original model remains unchanged.")
            return
        try:
            with open(out_path, "wb") as f:
                f.write(out_data)
            self.status.configure(
                text=f"Exported {changed:,} recoloured voxels using {shade_count} new shades to {os.path.basename(out_path)}."
            )
            messagebox.showinfo(
                "Export complete",
                f"Saved:\n{out_path}\n\n"
                f"Recoloured voxels: {changed:,}\n"
                f"Matched voxels: {considered:,}\n"
                f"Generated shades: {shade_count}\n\n"
                "Open the exported file in MagicaVoxel to inspect it."
            )
        except Exception as exc:
            messagebox.showerror("Could not save file", str(exc))
            self.status.configure(text="Export failed.")


def main():
    root = tk.Tk()
    try:
        style = ttk.Style()
        if "vista" in style.theme_names():
            style.theme_use("vista")
    except Exception:
        pass
    VoxelConcreteApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()

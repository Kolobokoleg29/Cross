#!/usr/bin/env python3
"""Census of Crostic reference raster/visual assets (evidence only)."""
from __future__ import annotations

import csv
import hashlib
import json
import re
import zipfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = ROOT / "reference"
INVENTORY = ROOT / "docs/polish/reference/asset-inventory.csv"
OUT = ROOT / "docs/polish/evidence/visual-audit"

GROUPS = {
    "01": "Игровая механика: клетки, фраза, клавиатура, подсказки",
    "02": "Иконки управления, навигации, настроек и статусов",
    "03": "Панели, фоны, рамки, кнопки и геометрические формы",
    "04": "Ранги, классы, медали, кубки и достижения",
    "05": "Магазин, валюта, реклама и предложения",
    "06": "Daily, задания, quiz, прогресс и награды",
    "07": "Бренд, промо и крупные иллюстрации",
    "08": "Свечения, лучи, частицы и декоративные эффекты",
}

GROUP_NAMES = {
    "01": """keyboard_tooltip_arrow_0;Lock;backspace_icon;Hint;checkmark;question_orange;keyboard_button_T;pensil_icon;keyboard_icon;phrase_bg;Fifty_in;cell_background;question_white;lb-edit;cell_select_frame;phrase_bottom_shadow;question;Lock small;keyboard_button_M;delete_icon;checkmark_2;cell_shadow;Hint Sale;cell_frame_tutorial;FiftyFifty;hide_keyboard_icon;cell_circle_shadow;Checkmark;hint_icon;Hint_d;cell_frame;bonus_hints_icon_0;bonus_hints_menu_icon_0""".split(";"),
    "02": """Add Token Button_0;privacy;SettingsButtonIcon;cross_icon;tooltip_arrow;StatisticButtonIcon;home_icon;menu_timer_icon;settings_button_icon;сompleted_levels_icon;sound_icon;Timer;Close Small;resore_purchases_icon;share_icon;exit_game_icon;vertical cross;play_icon;horizontal_triangle;language_icon;menu_info_icon;close_button_icon;close_button;vibro_icon;solved_words_icon;font_size_icon;home;terms;start_game_icon;contact_support_icon;BackButtonIcon;Play;back_button_icon;HomeButtonIcon;restart_icon;find_icon_0;play;Add Token Button;timer;timer_small""".split(";"),
    "03": """Border_r48_w3_0;rounded_6_0;shadow_rounded_12;rounded_12_shadow;Counter BG;border_rounded_12;Bg(Pic);rounded_5;shadow;rounded_20;Button Small Shadow;circle126_main;rounded_12;white_main;Radius Full (H 28);Badge;lb-mask;shadowTODO_compress;rounded_16;Tail;Radius 12;double_circle;rounded_30;circle;MenuBaseBackground;Radius 12 Blur 10;Button Small;Button Small Secondary;shadow_rounded_5;scroll_handle;Radius 12 (1 pt);circle_r40_0;quiz_border;border_r40_w1_0;Border_r48_w3-1_0;rounded_8_0;quiz_card;Radius_Full_h32_0;Circle_r48_0;Rectangle 19956914 (2)_0;UISprite;Background;UIMask;Circle;Ellipse 180;scroll_shadow;Rectangle 2068;Radius Full (H 36);Radius 10;Radius 16;Radius 6;pixel;Radius Full (H 14);circle_22_x3;Radius 16 (1 pt);Toggle;circle_r16;Rectangle_1;Round Button Background;Rectangle;button;Radius 20;circle_r20;circle_6;Toggle Bg;Rectangle 19956914 (3)_0;Button Shadow;TutorShadow""".split(";"),
    "04": """Medal_Gold_0;Medal_Bronze_0;trophy1;17_1_magister;16_1_candidate_magister;10_1_candidate_expert;11_0_expert;11_1_expert;trophy2_inactive;10_0_candidate_expert;Racing Challenge;04_1_F;18_1_senior_magister;15_0_senior_master;09_1_A;achieved_icon_class;trophy3;18_0_senior_magister;03_1_G;classes_cup;IQButtonIcon;13_0_candidate_master;02_1_H;12_0_senior_expert;05_1_E;08_1_B;expert_pass_icon;17_0_magister;trophy1_inactive;trophy3_inactive;IQ_BIG_Icon;trophy2;13_1_candidate_master;12_1_senior_expert;06_1_D;07_1_C;theme_checkpoint;00_1_J;14_1_master;15_1_senior_master;14_0_master;16_0_candidate_magister;IQ;classes_back_icon;01_1_I;classes_progress_icon;expert_pass_icon_button_0;cup_expert_pass_icon_0;Medal_Silver_0;medal""".split(";"),
    "05": """shop_more_coins_0;shop_coin_icon_0;no_ads_expert_pass_0;shop_gift_0;Ads;shop_icon;Ad Sale;AdsButtonIcon;Shop;Lives;Coin;ad_icon;Coins;icon Play (2)_0;shop_vertical_cross_0;Btn 58_3x;Bank Background;Life;cross;Btn 58 shadow_3x;noads;coin;AD;Unlim""".split(";"),
    "06": """claime_icon_0;Quest Small_0;Quest Large_0;RewardTitle;Change Task Background;progress_live;Daily Small;menu_icon_daily_active;quiz_done_choose_icon;daily_unlocked_icon;Daily Large;Progress Point;Bonus Task Completed;menu_icon_daily;progressBarEnd;quiz_select_icon;quiz_progress_faile;Change Task;Bonus Task Background;daily_locked_icon;Progress Point Inner;Bonus Task;Daily Time Completed;Gift;quiz_error_icon;quiz_done_correct_icon;education;daily_quests_hat_0;daily_unlock_icon""".split(";"),
    "07": """SplashLogo;personal;map;border_map;logo;Rate Us;like 1;tutorial_hand;image;bg_game_0""".split(";"),
    "08": """Glow;Exclamation Mark;Reward Glow;ray_white;Sharp;ray;petal;NegativeRounding;star_icon_1;star_icon_0;Loading Big;Ray;star""".split(";"),
}
GROUP_NAMES = {key: [name for name in value if name] for key, value in GROUP_NAMES.items()}

# Pictograms/emblems/control symbols. Large cards, panels and promo art are not icons.
ICON_NAMES = {
    "01": set("""keyboard_tooltip_arrow_0;Lock;backspace_icon;Hint;checkmark;question_orange;pensil_icon;keyboard_icon;Fifty_in;question_white;lb-edit;question;Lock small;delete_icon;checkmark_2;Hint Sale;FiftyFifty;hide_keyboard_icon;Checkmark;hint_icon;Hint_d;bonus_hints_icon_0;bonus_hints_menu_icon_0""".split(";")),
    "02": set(GROUP_NAMES["02"]),
    "03": set(),
    "04": set(GROUP_NAMES["04"]) - {"trophy1", "trophy1_inactive", "trophy2", "trophy2_inactive", "trophy3", "trophy3_inactive", "Racing Challenge", "classes_cup", "IQ", "IQ_BIG_Icon"},
    "05": set("""shop_more_coins_0;shop_coin_icon_0;no_ads_expert_pass_0;shop_gift_0;Ads;shop_icon;Shop;ad_icon;shop_vertical_cross_0;Life;Coin;coin;cross;Unlim;AD""".split(";")),
    "06": set("""claime_icon_0;menu_icon_daily_active;quiz_done_choose_icon;daily_unlocked_icon;menu_icon_daily;quiz_select_icon;quiz_progress_faile;Change Task;daily_locked_icon;quiz_error_icon;quiz_done_correct_icon;daily_quests_hat_0""".split(";")),
    "07": {"personal"},
    "08": {"Exclamation Mark"},
}


def hashes(paths):
    return {hashlib.sha256(path.read_bytes()).hexdigest() for path in paths}


def walk(node):
    yield node
    for child in node.get("children", []):
        yield from walk(child)



def write_group_contact_sheets(enriched):
    """Small labelled previews make the functional census visually auditable."""
    from PIL import Image, ImageDraw, ImageFont

    target = OUT / "reference-groups"
    target.mkdir(parents=True, exist_ok=True)
    font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
    font = ImageFont.truetype(font_path, 11) if Path(font_path).exists() else ImageFont.load_default()
    cell_w, cell_h, thumb = 156, 174, 124
    for group in sorted(GROUPS):
        items = [row for row in enriched if row["functional_group_id"] == group]
        columns = 6 if len(items) <= 42 else 5
        rows_count = (len(items) + columns - 1) // columns
        sheet = Image.new("RGB", (columns * cell_w, rows_count * cell_h + 34), "#d9dee7")
        draw = ImageDraw.Draw(sheet)
        draw.rectangle((0, 0, sheet.width, 30), fill="#172538")
        draw.text((10, 8), f"{group} · {GROUPS[group]} · {len(items)}", font=font, fill="white")
        for index, row in enumerate(items):
            x = (index % columns) * cell_w
            y = 34 + (index // columns) * cell_h
            for cy in range(0, thumb, 12):
                for cx in range(0, thumb, 12):
                    fill = "#ffffff" if (cx // 12 + cy // 12) % 2 == 0 else "#edf1f5"
                    draw.rectangle((x + 16 + cx, y + 4 + cy,
                                    x + 16 + cx + 11, y + 4 + cy + 11), fill=fill)
            image = Image.open(ROOT / row["evidence_file"]).convert("RGBA")
            image.thumbnail((thumb, thumb), Image.Resampling.LANCZOS)
            px = x + 16 + (thumb - image.width) // 2
            py = y + 4 + (thumb - image.height) // 2
            sheet.paste(image, (px, py), image)
            label = f"{row['path_id']} · {row['name']}"
            if len(label) > 25:
                label = label[:23] + "…"
            draw.text((x + 7, y + 134), label, font=font, fill="#172538")
            marker = "icon/emblem" if row["icon_or_emblem"] == "yes" else "image"
            draw.text((x + 7, y + 151), f"{marker} · {float(row['width']):.0f}×{float(row['height']):.0f}",
                      font=font, fill="#53657b")
        sheet.save(target / f"group-{group}.jpg", quality=88, optimize=True)


def main():
    rows = list(csv.DictReader(INVENTORY.open(encoding="utf-8")))
    assert len(rows) == 274
    name_to_group = {}
    for group, names in GROUP_NAMES.items():
        for name in names:
            assert name not in name_to_group, f"duplicate group assignment: {name}"
            name_to_group[name] = group
    inventory_names = {row["name"] for row in rows}
    assert set(name_to_group) == inventory_names, (
        f"missing={sorted(inventory_names - set(name_to_group))}; "
        f"extra={sorted(set(name_to_group) - inventory_names)}"
    )

    group_counts, icon_counts = Counter(), Counter()
    enriched, sprite_paths = [], []
    for row in rows:
        group = name_to_group[row["name"]]
        is_icon = (row["name"] in ICON_NAMES[group]
                   and (row["asset"], row["path_id"]) != ("sharedassets0.assets", "211"))
        group_counts[group] += 1
        icon_counts[group] += int(is_icon)
        sprite_path = ROOT / row["evidence_file"]
        sprite_paths.append(sprite_path)
        enriched.append({**row, "functional_group": GROUPS[group],
                         "functional_group_id": group,
                         "icon_or_emblem": "yes" if is_icon else "no"})

    assert dict(sorted(group_counts.items())) == {
        "01": 34, "02": 41, "03": 69, "04": 50,
        "05": 26, "06": 31, "07": 10, "08": 13,
    }
    assert sum(icon_counts.values()) == 135

    texture_paths = sorted((REFERENCE / "apk/unity-export/Texture2D").glob("*.png"))
    fact_paths = sorted((REFERENCE / "apk/assets/embedded/fact_image").glob("*.png"))
    assert len(texture_paths) == 79 and len(fact_paths) == 2
    union_paths = sprite_paths + texture_paths + fact_paths
    union_unique = len(hashes(union_paths))

    apk = REFERENCE / "apk/com.severex.cross.word.puzzle.logic-75046.apk"
    raster_ext = re.compile(r"\.(?:png|jpe?g|webp|gif|bmp)$", re.I)
    with zipfile.ZipFile(apk) as archive:
        raw_rasters = [name for name in archive.namelist() if raster_ext.search(name)]
        raw_hashes = {hashlib.sha256(archive.read(name)).hexdigest() for name in raw_rasters}
    raw_fact = [n for n in raw_rasters if n.startswith("assets/embedded/fact_image/")]
    raw_launcher = [n for n in raw_rasters if "ic_launcher" in n or "/app_icon" in n]
    raw_other = [n for n in raw_rasters if n not in raw_fact + raw_launcher]
    assert len(raw_rasters) == 998
    with zipfile.ZipFile(apk) as archive:
        extra_image_resources = [n for n in archive.namelist()
                                 if n.lower().endswith((".ico", ".svg"))]
    assert extra_image_resources == ["assets/favicon.ico", "res/raw/shape_corner.svg"]

    component_totals, per_tree = Counter(), {}
    for stem in ("game", "menu", "levels"):
        tree = json.loads((REFERENCE / f"research/{stem}-tree.json").read_text())
        counts = Counter()
        for node in walk(tree):
            counts["nodes"] += 1
            counts["active_nodes"] += int(bool(node.get("active")))
            for component, value in node.get("components", {}).items():
                counts[component] += 1
                if component == "Image":
                    sprite = value.get("sprite") if isinstance(value, dict) else None
                    counts["Image:no_sprite" if not sprite or sprite == "0:0" else "Image:with_sprite"] += 1
        per_tree[stem] = dict(counts)
        component_totals.update(counts)

    spine_files = list((REFERENCE / "apk/unity-export").glob("text-*.skel"))
    spine_atlases = list((REFERENCE / "apk/unity-export").glob("text-*.atlas"))
    assert len(spine_files) == 13 and len(spine_atlases) == 10

    result = {
        "schemaVersion": 1,
        "analysisDate": "2026-12-09",
        "reference": {"app": "Crostic", "package": "com.severex.cross.word.puzzle.logic", "version": "7.5.0", "versionCode": 75046},
        "scopeNotes": [
            "Functional groups and icon flags are our classification, not Unity folders.",
            "274 Sprite objects contain 265 distinct pixel payloads (9 redundant object copies).",
            "79 Texture2D objects contain 78 distinct pixel payloads.",
            "The 355 Sprite/Texture2D/Fact files contain 339 distinct pixel payloads after exact SHA-256 deduplication.",
            "Raw Android resources are reported separately because most belong to ad SDKs and density variants.",
            "No editable C# project is available; code-drawn counts are limited to serialized main prefab trees.",
        ],
        "workspace": {
            "referenceFiles": sum(1 for p in REFERENCE.rglob("*") if p.is_file()),
            "referencePng": sum(1 for p in REFERENCE.rglob("*.png") if p.is_file()),
            "referenceJpg": sum(1 for p in REFERENCE.rglob("*.jpg") if p.is_file()),
            "note": "Workspace PNG/JPG totals include duplicate export folders and video evidence frames; they are not unique game artwork.",
        },
        "sprites": {
            "metadataObjects": 274,
            "uniqueDisplayNames": len(inventory_names),
            "uniquePixelPayloads": len(hashes(sprite_paths)),
            "groups": [{"id": g, "name": GROUPS[g], "images": group_counts[g],
                        "iconsOrEmblems": icon_counts[g],
                        "otherImages": group_counts[g] - icon_counts[g]}
                       for g in sorted(GROUPS)],
            "iconsOrEmblemsTotal": sum(icon_counts.values()),
            "nonIconTotal": 274 - sum(icon_counts.values()),
        },
        "textures": {
            "objects": len(texture_paths),
            "uniquePixelPayloads": len(hashes(texture_paths)),
            "packedAtlases": ["MainAtlas", "DailyQuest", "Classes", "Cross Promo Atlas", "Atlas2"],
            "fontAtlases": ["OpenSans-SemiBold SDF Atlas", "Roboto-Regular SDF Atlas", "TMP_Placeholder_Bold Atlas"],
            "standaloneOrOtherTextures": 71,
        },
        "embeddedFactImages": {"files": len(fact_paths), "names": [p.name for p in fact_paths]},
        "extractedRasterUnion": {"files": len(union_paths), "uniquePixelPayloads": union_unique},
        "rawAndroidApk": {
            "rasterFiles": len(raw_rasters),
            "additionalIcoOrSvgFiles": extra_image_resources,
            "allImageLikeResourcesIncludingIcoSvg": len(raw_rasters) + len(extra_image_resources),
            "uniquePixelPayloads": len(raw_hashes),
            "embeddedFactImages": len(raw_fact),
            "launcherDensityVariants": len(raw_launcher),
            "otherAndroidSdkResources": len(raw_other),
            "allRawPlusUnitySpriteTextureUniquePixelPayloads": len(raw_hashes | hashes(union_paths)),
            "note": "998 excludes resources inside the Unity data bundle and is not a count of unique artwork. The combined unique count is 948 common raster payloads + 274/79 Unity objects with exact SHA-256 deduplication; ICO/SVG are listed separately.",
        },
        "engineComposedVisuals": {
            "scope": "game-tree.json + menu-tree.json + levels-tree.json only",
            "perTree": per_tree,
            "totals": {
                "nodes": component_totals["nodes"],
                "imageComponents": component_totals["Image"],
                "imageWithSprite": component_totals["Image:with_sprite"],
                "solidColorImageWithoutSprite": component_totals["Image:no_sprite"],
                "textMeshPro": component_totals["TextMeshProUGUI"],
                "textMeshProWithAnimation": component_totals["TextMeshProUGUIWithAnimation"],
                "rawImage": component_totals["RawImage"],
                "skeletonGraphic": component_totals["SkeletonGraphic"],
                "gradients": component_totals["Gradient"],
                "nonDrawingGraphics": component_totals["NonDrawingGraphic"],
            },
            "spine": {"skeletalFiles": len(spine_files), "atlasFiles": len(spine_atlases),
                      "note": "Runtime skeletal animation data, not pre-rendered PNG frames and not game puzzle JSON."},
        },
        "allUnityBundleObjects": {"objects": 25187, "gameObjects": 5187, "rectTransforms": 3166,
                                  "sprites": 274, "texture2D": 79, "textAssets": 29, "audioClips": 17},
    }

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "reference-asset-census.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    fields = ["asset", "path_id", "name", "width", "height", "atlas", "functional_group_id",
              "functional_group", "icon_or_emblem", "usage_count", "used_in", "border_evidence", "evidence_file"]
    with (OUT / "reference-sprites-by-group.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(enriched)
    write_group_contact_sheets(enriched)
    print(json.dumps({"sprites": result["sprites"], "textures": result["textures"],
                      "extractedRasterUnion": result["extractedRasterUnion"],
                      "rawAndroidApk": result["rawAndroidApk"],
                      "engineComposedVisuals": result["engineComposedVisuals"]["totals"],
                      "spine": result["engineComposedVisuals"]["spine"]}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

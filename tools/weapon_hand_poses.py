"""Diagnostic grip-pose data and the manifest of supported weapon sprites.

Gameplay uses prop-only layers and the original right fist as a shared hand;
the left fist is mirrored from that same source. These legacy poses remain
only for optional hand-splitting experiments.
"""
# Store weapons that get a tight preview crop from the clean prop-only layer.
SHOP_WEAPON_IDS = frozenset({
    'shop_knuckles',
    'shop_bat',
    'shop_pistol',
    'shop_smg',
    'shop_rifle',
    'shop_branch',
    'shop_deagle',
    'shop_m4a4',
    'shop_awp',
})

# Legacy grip-pose map for diagnostics only; gameplay uses the shared character hand.
HAND_POSE_FOR_WEAPON: dict[str, str] = {
    'akm_veteran': 'fist',
    'butcher_cleaver': 'fist',
    'cleaner_flamer': 'fist',
    'cold_dawn_katana': 'fist',
    'fireman_axe': 'fist',
    'hedgehog_grenade': 'fist',
    'molotov': 'fist',
    'mosin_quiet': 'fist',
    'nail_launcher': 'fist',
    'nailed_bat': 'fist',
    'pipe_shotgun': 'fist',
    'ppsh_violin': 'fist',
    'rusty_crowbar': 'fist',
    'rusty_pistol': 'fist',
    'sawed_off': 'fist',
    'shop_awp': 'fist',
    'shop_bat': 'fist',
    'shop_branch': 'fist',
    'shop_deagle': 'fist',
    'shop_knuckles': 'fist',
    'shop_m4a4': 'fist',
    'shop_pistol': 'fist',
    'shop_rifle': 'fist',
    'shop_smg': 'fist',
    'urban_machete': 'fist',
}

# Expected source IDs keep the publishing script from silently omitting art.
SUPPORTED_WEAPON_IDS = frozenset(HAND_POSE_FOR_WEAPON)

# Diagnostic anchors for the legacy split-layer pipeline. Coordinates are in
# the 402×600 sprite frame; they do not affect production weapon placement.
GRIP_TARGET_FOR_POSE: dict[str, tuple[float, float]] = {
    'open': (273.0, 334.0),
    'fist': (267.0, 327.0),
}

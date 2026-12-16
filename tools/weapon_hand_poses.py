"""Pose and grip anchors used by the per-weapon hand build pipeline."""

# These weapon previews use a separate unmasked prop composite so items remain
# complete when shown without the character's forearm in the store card.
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

# Every weapon gets its own generated hand layer. The initial shapes are grouped
# by grip type; moving an ID here changes only that weapon's hand pose.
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

# The closed fist cut from the original character is smaller than the open grip
# hand, so the weapon handle lands at its palm center instead of the open-hand
# center. Coordinates are in the 402×600 sprite frame.
GRIP_TARGET_FOR_POSE: dict[str, tuple[float, float]] = {
    'open': (273.0, 334.0),
    'fist': (267.0, 327.0),
}

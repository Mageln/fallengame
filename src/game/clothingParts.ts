// Файл сгенерирован tools/split-character-parts.py — править вручную не нужно.
// Какие детали тела красит предмет одежды и из каких деталей состоит костюм.
// Детали совпадают с деталями тела, поэтому одежда меняется вместе с рукой.

export type GarmentPart =
  | 'torso'
  | 'thigh_left'
  | 'thigh_right'
  | 'shin_left'
  | 'shin_right'
  | 'foot_left'
  | 'foot_right'
  | 'upper_arm_left'
  | 'forearm_left'
  | 'hand_left'
  | 'upper_arm_right'
  | 'forearm_right'
  | 'head'
  | 'hand_right'
  | 'cuff';

export const CLOTHING_PARTS: Record<string, readonly GarmentPart[]> = {
  'body_inferno': ["forearm_left", "torso", "upper_arm_left", "upper_arm_right"],
  'body_toxic': ["forearm_left", "torso", "upper_arm_left", "upper_arm_right"],
  'body_traveler': ["forearm_left", "torso", "upper_arm_left", "upper_arm_right"],
  'feet_cosmic': ["foot_left", "foot_right"],
  'feet_guard': ["foot_left", "foot_right"],
  'feet_inferno': ["foot_left", "foot_right"],
  'feet_traveler': ["foot_left", "foot_right"],
  'head_inferno': ["head"],
  'head_ranger': ["head"],
  'head_volt': ["head"],
  'legs_cosmic': ["shin_left", "shin_right", "thigh_left", "thigh_right", "torso"],
  'legs_raider': ["shin_left", "shin_right", "thigh_left", "thigh_right", "torso"],
  'legs_traveler': ["shin_left", "shin_right", "thigh_left", "thigh_right", "torso"],
  'legs_volt': ["shin_left", "shin_right", "thigh_left", "thigh_right", "torso"],
  'mil_assault_body': ["cuff", "forearm_left", "forearm_right", "torso", "upper_arm_left", "upper_arm_right"],
  'mil_assault_feet': ["foot_left", "foot_right"],
  'mil_assault_head': ["head"],
  'mil_assault_legs': ["shin_left", "shin_right", "thigh_left", "thigh_right", "torso"],
  'mil_scout_body': ["cuff", "forearm_left", "forearm_right", "torso", "upper_arm_left", "upper_arm_right"],
  'mil_scout_feet': ["foot_left", "foot_right"],
  'mil_scout_head': ["head"],
  'mil_scout_legs': ["shin_left", "shin_right", "thigh_left", "thigh_right", "torso"],
  'shop_armor': ["forearm_left", "torso", "upper_arm_left", "upper_arm_right"],
  'shop_boots': ["foot_left", "foot_right"],
  'shop_helmet': ["head"],
  'shop_jacket': ["forearm_left", "torso", "upper_arm_left", "upper_arm_right"],
  'shop_pants': ["shin_left", "shin_right", "thigh_left", "thigh_right", "torso"],
};

export const SUIT_PARTS: Record<string, readonly GarmentPart[]> = {
  'suit_fire': ["cuff", "foot_left", "foot_right", "forearm_left", "forearm_right", "hand_left", "head", "shin_left", "shin_right", "thigh_left", "thigh_right", "torso", "upper_arm_left", "upper_arm_right"],
  'suit_oni': ["cuff", "foot_left", "foot_right", "forearm_left", "forearm_right", "hand_left", "head", "shin_left", "shin_right", "thigh_left", "thigh_right", "torso", "upper_arm_left", "upper_arm_right"],
};

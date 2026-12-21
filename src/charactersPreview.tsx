import { createRoot } from 'react-dom/client';
import { CharacterParts, CuffLayer } from './components/CharacterParts';
import { HeldWeapon } from './components/HeldWeapon';
import './style/CharactersPreview.scss';

const WEAPONS = ['shop_m4a4', 'shop_awp', 'shop_rifle', 'shop_smg', 'shop_pistol', 'rusty_pistol', 'akm_veteran', 'shop_bat'];
const CLOTHES: Record<string, string[]> = {
  'шлем Гвардии': ['feet_guard'],
  'военный штурмовой': ['mil_assault_legs', 'mil_assault_feet', 'mil_assault_body', 'mil_assault_head'],
  'разведчик': ['mil_scout_legs', 'mil_scout_feet', 'mil_scout_body', 'mil_scout_head'],
  'огненный костюм': ['suit_fire', 'suit_fire_lines'],
  'костюм Они': ['suit_oni', 'suit_oni_lines'],
};

const WeaponCard = ({ id }: { id: string }) => <div className="card">
  <div className="frame"><div className="sprite">
    <CharacterParts equipmentIds={['suit_oni']} weaponId={id} className="body" />
    <HeldWeapon weaponId={id} className="overlay" />
    <CuffLayer equipmentIds={["suit_oni"]} className="overlay" />
  </div></div>
  <span>{id}</span>
</div>;

const ClothCard = ({ name, ids }: { name: string; ids: string[] }) => <div className="card">
  <div className="frame"><div className="sprite">
    <CharacterParts equipmentIds={ids} weaponId="shop_pistol" className="body" />
    <HeldWeapon weaponId="shop_pistol" className="overlay" />
    <CuffLayer equipmentIds={ids} className="overlay" />
  </div></div>
  <span>{name}</span>
</div>;

createRoot(document.getElementById('root')!).render(<main>
  <h1>Оружие в руке</h1>
  <div className="row">{WEAPONS.filter(Boolean).map(id => <WeaponCard key={id} id={id} />)}</div>
  <h1>Одежда</h1>
  <div className="row">{Object.entries(CLOTHES).map(([name, ids]) => <ClothCard key={name} name={name} ids={ids} />)}</div>
</main>);

import { View, SplitLayout, SplitCol } from '@vkontakte/vkui';
import { useActiveVkuiLocation } from '@vkontakte/vk-mini-apps-router';
import { Persik, Home } from './panels';
import { DEFAULT_VIEW_PANELS } from './routes';

export const App = () => {
  const { panel = DEFAULT_VIEW_PANELS.HOME } = useActiveVkuiLocation();
  return (
    <SplitLayout>
      <SplitCol>
        <View activePanel={panel}>
          <Home id="home" />
          <Persik id="persik" />
        </View>
      </SplitCol>
    </SplitLayout>
  );
};

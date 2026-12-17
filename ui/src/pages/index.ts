import type { ComponentType } from 'react';
import type { Account, PageKey } from '../types';
import { AllAccountsPage } from './AllAccountsPage';
import { ChatPage } from './ChatPage';
import { GeneralPage } from './GeneralPage';
import { InventoryPage } from './InventoryPage';
import { ItemsPage } from './ItemsPage';
import { LogPage } from './LogPage';
import { MapPage } from './MapPage';
import { PartyPage } from './PartyPage';
import { ProtectionPage } from './ProtectionPage';
import { SkillsPage } from './SkillsPage';
import { StatisticsPage } from './StatisticsPage';
import { TrainingPage } from './TrainingPage';

export { AllAccountsPage };

export const PAGE_COMPONENTS: Record<PageKey, ComponentType<{ account: Account }>> = {
  general: GeneralPage,
  training: TrainingPage,
  skills: SkillsPage,
  protection: ProtectionPage,
  party: PartyPage,
  inventory: InventoryPage,
  items: ItemsPage,
  map: MapPage,
  statistics: StatisticsPage,
  chat: ChatPage,
  log: LogPage,
};

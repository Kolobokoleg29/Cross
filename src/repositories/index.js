// src/repositories/index.js
import { EventBus, eventBus } from './EventBus';
import { EconomyRepository } from './EconomyRepository';
import { ProgressRepository } from './ProgressRepository';
import { DailyRepository } from './DailyRepository';
import { SettingsRepository } from './SettingsRepository';
import { PurchasesRepository } from './PurchasesRepository';
import { CloudMetaRepository } from './CloudMetaRepository';
import { CloudRepository } from './CloudRepository';
import { QuestsRepository } from './QuestsRepository';

const economy = new EconomyRepository();
const progress = new ProgressRepository();
const daily = new DailyRepository();
const settings = new SettingsRepository();
const purchases = new PurchasesRepository();
const cloudMeta = new CloudMetaRepository();
const quests = new QuestsRepository();

const cloud = new CloudRepository(
    null,
    economy,
    progress,
    daily,
    settings,
    purchases,
    cloudMeta,
    quests
);

export function setCloudPlayer(player) {
    cloud.setPlayer(player);
}

export {
    economy,
    progress,
    daily,
    settings,
    purchases,
    cloudMeta,
    quests,
    cloud,
    eventBus,
    EconomyRepository,
    ProgressRepository,
    DailyRepository,
    SettingsRepository,
    PurchasesRepository,
    CloudMetaRepository,
    CloudRepository,
    QuestsRepository,
    EventBus,
};
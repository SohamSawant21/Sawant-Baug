import * as THREE from 'three';

export type ToolMode = 'nail' | 'hook';
export type CashewColorType = 'yellow' | 'red';
export type ZoneId = 'courtyard' | 'dongar';
export type ContainerTier = 'none' | 'paintBucket' | 'wovenTopli' | 'jumboTopli';
export type BucketTier = 'paint' | 'woven' | 'jumbo';
export type BucketPlacementState = 'carried' | 'placed';
export type GraphicsQuality = 'high' | 'balanced' | 'low';

export interface CashewItem {
  colorType: CashewColorType;
  isHeirloom: boolean;
}

export type UpgradeId =
  | 'paint_bucket'
  | 'bamboo_nail'
  | 'long_nail'
  | 'woven_topli'
  | 'konkan_chappals'
  | 'spring_flick'
  | 'branch_hook'
  | 'drying_mat'
  | 'multi_prong'
  | 'jumbo_topli';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  cost: number;
  description: string;
  requires?: UpgradeId;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'paint_bucket',
    name: 'Paint Bucket',
    cost: 110,
    description: 'Carry 15 cashews & place under trees with [G] (4.5m toss radius).'
  },
  {
    id: 'konkan_chappals',
    name: 'Sturdy Konkan Chappals',
    cost: 160,
    description: 'Increases walk speed across the laterite orchard by +35%.'
  },
  {
    id: 'bamboo_nail',
    name: 'Bamboo Pole + 3" Nail',
    cost: 220,
    description: 'Stand tall to skewer 3 cashews per jab and flick them into your bucket.',
    requires: 'paint_bucket'
  },
  {
    id: 'woven_topli',
    name: 'Woven Bamboo Topli',
    cost: 260,
    description: 'Carry 60 cashews with a wider 6.5m toss radius.',
    requires: 'paint_bucket'
  },
  {
    id: 'long_nail',
    name: 'Long Kebab Nail',
    cost: 280,
    description: 'Increases nail skewer capacity 3 → 6 and adds +0.6m reach.',
    requires: 'bamboo_nail'
  },
  {
    id: 'spring_flick',
    name: 'Spring-Flick Trigger',
    cost: 360,
    description: 'Auto-flicks full stacks straight into carried or distant bucket (+25% jab speed).',
    requires: 'bamboo_nail'
  },
  {
    id: 'branch_hook',
    name: 'Branch-Shaker Iron Hook',
    cost: 420,
    description: 'Press [Q] to flip pole and shake tree branches, raining 8–12 ripe cashews.',
    requires: 'bamboo_nail'
  },
  {
    id: 'drying_mat',
    name: 'Sun-Drying Angan Mat',
    cost: 480,
    description: 'Dry nuts on the courtyard mat (25s) for 2.25× value (₹180/kg).'
  },
  {
    id: 'jumbo_topli',
    name: 'Jumbo Cane Topli',
    cost: 650,
    description: 'Carry 150 cashews with an 8.0m toss radius for sweeping orchard rows.',
    requires: 'woven_topli'
  },
  {
    id: 'multi_prong',
    name: 'Multi-Prong Fork Tip',
    cost: 750,
    description: 'Increases nail capacity to 10 + mild bonda magnet assist.',
    requires: 'long_nail'
  }
];

export const DAY_DURATION_SECONDS = 180; // 3-minute day cycle
export const DRY_DURATION_SECONDS = 25;
export const CASHEWS_PER_KG = 10;
export const WET_PRICE_PER_KG = 80;
export const DRIED_PRICE_PER_KG = 180;
export const WILD_WET_PRICE_PER_KG = 160;
export const WILD_DRIED_PRICE_PER_KG = 360;
export const DEMO_GOAL_RUPEES = 1500;
export const DONGAR_GOAL_RUPEES = 6500;

const SAVE_STORAGE_KEY = 'konkan_kaju_save_v1';
const QUALITY_STORAGE_KEY = 'sawant_baug_quality';

interface SavedData {
  day: number;
  balance: number;
  unlocked: UpgradeId[];
  totalCashewsSkewered: number;
  totalRupeesEarned: number;
  bestSkewerStreak: number;
  upperTerraceUnlocked: boolean;
  endlessMode: boolean;
  tutorialCompleted: boolean;
  tutorialStep: number;
  isMuted?: boolean;
  activeZone?: ZoneId;
  crateWildWetCount?: number;
  matWildDryingCount?: number;
  matWildDriedCount?: number;
}

export interface SkeweredCashew {
  colorType: CashewColorType;
  isHeirloom: boolean;
}

export interface DaySaleSummary {
  day: number;
  wetCount: number;
  driedCount: number;
  unfinishedMatCount: number;
  wetKg: number;
  driedKg: number;
  wetEarnings: number;
  driedEarnings: number;
  wildWetCount: number;
  wildDriedCount: number;
  wildUnfinishedMatCount: number;
  wildWetKg: number;
  wildDriedKg: number;
  wildWetEarnings: number;
  wildDriedEarnings: number;
  totalKg: number;
  totalEarnings: number;
  unStoredCount: number;
  isNightfall: boolean;
}

export class GameState {
  public activeZone: ZoneId = 'courtyard';
  public day = 1;
  public dayTime = 0; // 0..DAY_DURATION_SECONDS
  public balance = 0;

  public bucketCount = 0;
  public bucketCashews: CashewItem[] = [];
  public pendingBucketCount = 0;
  public bucketState: BucketPlacementState = 'carried';
  public placedBucketPos = new THREE.Vector3(0, 0, 0);
  public crateWetCount = 0;
  public crateWildWetCount = 0;

  public matDryingCount = 0;
  public matWildDryingCount = 0;
  public matDryElapsed = 0;
  public matDriedCount = 0;
  public matWildDriedCount = 0;

  public skewered: SkeweredCashew[] = [];
  public isNailClogged = false;
  public toolMode: ToolMode = 'nail';
  public isCrouching = false;
  public isMuted = false;

  public isNightfall = false;
  public sunsetPromptShown = false;
  public unlocked = new Set<UpgradeId>();

  // Demo Goal & Run Stats
  public totalCashewsSkewered = 0;
  public totalRupeesEarned = 0;
  public bestSkewerStreak = 0;
  public currentSkewerStreak = 0;
  public upperTerraceUnlocked = false;
  public endlessMode = false;

  // Interactive Tutorial State (0..5 active steps, 6 = done)
  public tutorialStep = 0;
  public tutorialPickedCount = 0;
  public tutorialCompleted = false;
  public hasSavedGame = false;
  public graphicsQuality: GraphicsQuality = 'balanced';

  constructor() {
    this.loadQuality();
    this.load();
  }

  public loadQuality(): void {
    try {
      const q = window.localStorage.getItem(QUALITY_STORAGE_KEY);
      if (q === 'high' || q === 'balanced' || q === 'low') {
        this.graphicsQuality = q;
      }
    } catch {
      // Ignore storage errors
    }
  }

  public cycleGraphicsQuality(): GraphicsQuality {
    const next: GraphicsQuality =
      this.graphicsQuality === 'balanced'
        ? 'high'
        : this.graphicsQuality === 'high'
          ? 'low'
          : 'balanced';
    this.graphicsQuality = next;
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
    return next;
  }

  public hasUpgrade(id: UpgradeId): boolean {
    return this.unlocked.has(id);
  }

  public get containerTier(): ContainerTier {
    if (this.unlocked.has('jumbo_topli')) return 'jumboTopli';
    if (this.unlocked.has('woven_topli')) return 'wovenTopli';
    if (this.unlocked.has('paint_bucket')) return 'paintBucket';
    return 'none';
  }

  public get hasBucket(): boolean {
    return this.containerTier !== 'none';
  }

  public get carriedCashews(): number {
    return this.bucketCount;
  }

  public get hasBambooStick(): boolean {
    return this.unlocked.has('bamboo_nail');
  }

  public get nailCapacity(): number {
    if (this.unlocked.has('multi_prong')) return 10;
    if (this.unlocked.has('long_nail')) return 6;
    if (this.unlocked.has('bamboo_nail')) return 3;
    return 0;
  }

  public get reachDistance(): number {
    if (!this.hasBambooStick) return 2.2;
    return this.unlocked.has('long_nail') ? 4.0 : 3.4;
  }

  public get carryCapacity(): number {
    switch (this.containerTier) {
      case 'jumboTopli':
        return 150;
      case 'wovenTopli':
        return 60;
      case 'paintBucket':
        return 15;
      case 'none':
        return 5;
    }
  }

  public get bucketTier(): BucketTier {
    if (this.unlocked.has('jumbo_topli')) return 'jumbo';
    if (this.unlocked.has('woven_topli')) return 'woven';
    return 'paint';
  }

  public get bucketName(): string {
    switch (this.containerTier) {
      case 'jumboTopli':
        return 'Jumbo Cane Topli';
      case 'wovenTopli':
        return 'Woven Bamboo Topli';
      case 'paintBucket':
        return 'Paint Bucket';
      case 'none':
        return 'Bare Hands';
    }
  }

  public get bucketTossRadius(): number {
    switch (this.containerTier) {
      case 'jumboTopli':
        return 8.0;
      case 'wovenTopli':
        return 6.5;
      case 'paintBucket':
        return 4.5;
      case 'none':
        return 0;
    }
  }

  public getEffectiveFlickRadius(): number {
    return this.hasAutoFlick ? 16.0 : this.bucketTossRadius + 1.5;
  }

  public get walkSpeedMultiplier(): number {
    return this.unlocked.has('konkan_chappals') ? 1.35 : 1.0;
  }

  public get hasAutoFlick(): boolean {
    return this.unlocked.has('spring_flick');
  }

  public get jabSpeedMultiplier(): number {
    return this.unlocked.has('spring_flick') ? 1.25 : 1.0;
  }

  public get hasBranchHook(): boolean {
    return this.unlocked.has('branch_hook');
  }

  public get hasDryingMat(): boolean {
    return this.unlocked.has('drying_mat');
  }

  public get hasMagnetAssist(): boolean {
    return this.unlocked.has('multi_prong');
  }

  public get dayProgress(): number {
    return Math.min(1, Math.max(0, this.dayTime / DAY_DURATION_SECONDS));
  }

  public get timeOfDayLabel(): string {
    if (this.isNightfall) return 'Nightfall';
    const p = this.dayProgress;
    if (p < 0.34) return 'Morning';
    if (p < 0.72) return 'Afternoon';
    return 'Sunset';
  }

  public get sellableCashewsCount(): number {
    return this.crateWetCount + this.matDryingCount + this.matDriedCount;
  }

  public get unStoredCashewsCount(): number {
    return this.bucketCount + this.pendingBucketCount + this.skewered.length;
  }

  public get canAcceptInBucket(): boolean {
    return this.bucketCount + this.pendingBucketCount + this.skewered.length < this.carryCapacity;
  }

  public get remainingBucketSpace(): number {
    return Math.max(0, this.carryCapacity - this.bucketCount - this.pendingBucketCount);
  }

  public get matDryProgress(): number {
    if (this.matDryingCount <= 0) return 0;
    return Math.min(1, this.matDryElapsed / DRY_DURATION_SECONDS);
  }

  public get matDryRemainingSeconds(): number {
    if (this.matDryingCount <= 0) return 0;
    return Math.max(0, Math.ceil(DRY_DURATION_SECONDS - this.matDryElapsed));
  }

  public recordSkewer(): void {
    this.totalCashewsSkewered += 1;
    this.currentSkewerStreak += 1;
    if (this.currentSkewerStreak > this.bestSkewerStreak) {
      this.bestSkewerStreak = this.currentSkewerStreak;
    }
  }

  public resetSkewerStreak(): void {
    this.currentSkewerStreak = 0;
  }

  /**
   * Advances tutorial step 0 when picking 5 fallen cashews by hand.
   * Returns true if step 0 just completed.
   */
  public recordBarePick(): boolean {
    if (this.tutorialCompleted || this.tutorialStep !== 0) return false;
    this.tutorialPickedCount = Math.min(5, this.tutorialPickedCount + 1);
    if (this.tutorialPickedCount >= 5) {
      this.tutorialStep = this.crateWetCount >= 15 ? 2 : 1;
      this.save();
      return true;
    }
    return false;
  }

  /**
   * Completes final tutorial step (step 5) when player flicks skewered cashews.
   * Returns true if tutorial just finished.
   */
  public recordSkewerFlick(): boolean {
    if (this.tutorialCompleted || this.tutorialStep !== 5) return false;
    this.tutorialStep = 6;
    this.tutorialCompleted = true;
    this.save();
    return true;
  }

  public skipTutorial(): void {
    this.tutorialStep = 6;
    this.tutorialCompleted = true;
    this.save();
  }

  public canBuyUpgrade(def: UpgradeDef): boolean {
    if (this.unlocked.has(def.id)) return false;
    if (def.requires && !this.unlocked.has(def.requires)) return false;
    return this.balance >= def.cost;
  }

  public buyUpgrade(def: UpgradeDef): boolean {
    if (!this.canBuyUpgrade(def)) return false;
    this.balance -= def.cost;
    this.unlocked.add(def.id);
    if (def.id === 'paint_bucket') {
      // Keep any 1–5 cashews currently held in bare hands and transfer them into the Paint Bucket
      this.bucketState = 'carried';
      if (!this.tutorialCompleted && this.tutorialStep <= 3) {
        this.tutorialStep = this.hasBambooStick ? 5 : 4;
      }
    } else if (!this.tutorialCompleted && def.id === 'bamboo_nail' && this.tutorialStep <= 4) {
      this.tutorialStep = 5;
    }
    this.save();
    return true;
  }

  /**
   * Advances daylight and sun-drying timers.
   * Returns `{ dryCompletedCount, sunsetJustReached }`.
   */
  public tick(dt: number): { dryCompletedCount: number; sunsetJustReached: boolean } {
    let dryCompletedCount = 0;
    let sunsetJustReached = false;

    if (this.dayTime < DAY_DURATION_SECONDS) {
      this.dayTime = Math.min(DAY_DURATION_SECONDS, this.dayTime + dt);
      if (this.dayTime >= DAY_DURATION_SECONDS && !this.isNightfall) {
        this.isNightfall = true;
        this.sunsetPromptShown = true;
        sunsetJustReached = true;
      }
    }

    if (!this.isNightfall && this.matDryingCount > 0) {
      this.matDryElapsed += dt;
      if (this.matDryElapsed >= DRY_DURATION_SECONDS) {
        dryCompletedCount = this.matDryingCount;
        this.matDriedCount += this.matDryingCount;
        this.matWildDriedCount += this.matWildDryingCount;
        this.matDryingCount = 0;
        this.matWildDryingCount = 0;
        this.matDryElapsed = 0;
      }
    }

    return { dryCompletedCount, sunsetJustReached };
  }

  /**
   * Reserves capacity for cashews currently flying toward the bucket.
   */
  public popSkeweredForFlight(): CashewItem[] {
    if (this.skewered.length === 0) return [];
    const space = this.remainingBucketSpace;
    if (space <= 0) return [];
    const moved = Math.min(space, this.skewered.length);
    const popped = this.skewered.splice(0, moved).map((s) => ({
      colorType: s.colorType,
      isHeirloom: s.isHeirloom
    }));
    this.pendingBucketCount += popped.length;
    return popped;
  }

  /**
   * Reserves 1 slot for a bare-hand cashew flying into the bucket.
   */
  public reserveSingleBucketSlot(): boolean {
    if (this.remainingBucketSpace <= 0) return false;
    this.pendingBucketCount += 1;
    return true;
  }

  /**
   * Commits a reserved flying cashew into the physical bucket pile on impact.
   */
  public commitCashewToBucket(
    colorType: CashewColorType,
    fromPending = true,
    isHeirloom = false
  ): boolean {
    if (fromPending && this.pendingBucketCount > 0) {
      this.pendingBucketCount -= 1;
    }
    if (this.bucketCount >= this.carryCapacity) return false;
    this.bucketCount += 1;
    this.bucketCashews.push({ colorType, isHeirloom });
    return true;
  }

  /**
   * Flicks skewered cashews into the player's carry bucket/topli.
   * Returns the number of cashews transferred.
   */
  public flickSkeweredToBucket(): number {
    if (this.skewered.length === 0) return 0;
    const space = this.remainingBucketSpace;
    if (space <= 0) return 0;
    const moved = Math.min(space, this.skewered.length);
    const popped = this.skewered.splice(0, moved);
    for (const item of popped) {
      this.bucketCashews.push({ colorType: item.colorType, isHeirloom: item.isHeirloom });
    }
    this.bucketCount += moved;
    return moved;
  }

  /**
   * Dumps bucket into Verandah / Field Crate. Returns count dumped.
   */
  public dumpToCrate(): number {
    if (this.skewered.length > 0) {
      const moved = Math.min(this.skewered.length, Math.max(0, this.carryCapacity - this.bucketCount));
      const popped = this.skewered.splice(0, moved);
      for (const item of popped) {
        this.bucketCashews.push({ colorType: item.colorType, isHeirloom: item.isHeirloom });
      }
      this.bucketCount += moved;
    }
    if (this.bucketCount <= 0) return 0;
    const amount = this.bucketCount;
    let wildAmount = 0;
    for (const item of this.bucketCashews) {
      if (item.isHeirloom) wildAmount++;
    }
    this.crateWetCount += amount;
    this.crateWildWetCount += wildAmount;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    if (!this.tutorialCompleted && this.tutorialStep <= 1 && this.crateWetCount >= 15) {
      this.tutorialStep = 2;
      this.save();
    }
    return amount;
  }

  /**
   * Dumps bucket onto the Sun-Drying Mat. Returns count dumped.
   */
  public dumpToMat(): number {
    if (!this.hasDryingMat || this.isNightfall) return 0;
    if (this.skewered.length > 0) {
      const moved = Math.min(this.skewered.length, Math.max(0, this.carryCapacity - this.bucketCount));
      const popped = this.skewered.splice(0, moved);
      for (const item of popped) {
        this.bucketCashews.push({ colorType: item.colorType, isHeirloom: item.isHeirloom });
      }
      this.bucketCount += moved;
    }
    if (this.bucketCount <= 0) return 0;

    const amount = this.bucketCount;
    let wildAmount = 0;
    for (const item of this.bucketCashews) {
      if (item.isHeirloom) wildAmount++;
    }
    if (this.matDryingCount > 0) {
      this.matDryElapsed =
        (this.matDryElapsed * this.matDryingCount) / (this.matDryingCount + amount);
    } else {
      this.matDryElapsed = 0;
    }
    this.matDryingCount += amount;
    this.matWildDryingCount += wildAmount;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    return amount;
  }

  /**
   * Non-destructive preview of today's Verandah & Drying Mat yield for the Kanta ledger.
   */
  public previewEveningSale(): DaySaleSummary {
    const stdCrateWet = Math.max(0, this.crateWetCount - this.crateWildWetCount);
    const stdUnfinishedMat = Math.max(0, this.matDryingCount - this.matWildDryingCount);
    const stdDried = Math.max(0, this.matDriedCount - this.matWildDriedCount);

    const wildCrateWet = Math.min(this.crateWetCount, this.crateWildWetCount);
    const wildUnfinishedMat = Math.min(this.matDryingCount, this.matWildDryingCount);
    const wildDried = Math.min(this.matDriedCount, this.matWildDriedCount);

    const wetCount = stdCrateWet + stdUnfinishedMat;
    const driedCount = stdDried;
    const wildWetCount = wildCrateWet + wildUnfinishedMat;
    const wildDriedCount = wildDried;

    const wetKg = wetCount / CASHEWS_PER_KG;
    const driedKg = driedCount / CASHEWS_PER_KG;
    const wildWetKg = wildWetCount / CASHEWS_PER_KG;
    const wildDriedKg = wildDriedCount / CASHEWS_PER_KG;
    const totalKg = wetKg + driedKg + wildWetKg + wildDriedKg;

    const wetEarnings = Math.round(wetKg * WET_PRICE_PER_KG);
    const driedEarnings = Math.round(driedKg * DRIED_PRICE_PER_KG);
    const wildWetEarnings = Math.round(wildWetKg * WILD_WET_PRICE_PER_KG);
    const wildDriedEarnings = Math.round(wildDriedKg * WILD_DRIED_PRICE_PER_KG);
    const totalEarnings = wetEarnings + driedEarnings + wildWetEarnings + wildDriedEarnings;

    return {
      day: this.day,
      wetCount,
      driedCount,
      unfinishedMatCount: stdUnfinishedMat,
      wetKg,
      driedKg,
      wetEarnings,
      driedEarnings,
      wildWetCount,
      wildDriedCount,
      wildUnfinishedMatCount: wildUnfinishedMat,
      wildWetKg,
      wildDriedKg,
      wildWetEarnings,
      wildDriedEarnings,
      totalKg,
      totalEarnings,
      unStoredCount: this.unStoredCashewsCount,
      isNightfall: this.isNightfall
    };
  }

  /**
   * Commits and settles all stored verandah/field cashews at the Evening Kanta Scale.
   */
  public settleEveningSale(): DaySaleSummary {
    const summary = this.previewEveningSale();

    this.skewered = [];
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    this.matDryingCount = 0;
    this.matWildDryingCount = 0;
    this.matDryElapsed = 0;
    this.crateWetCount = 0;
    this.crateWildWetCount = 0;
    this.matDriedCount = 0;
    this.matWildDriedCount = 0;

    this.balance += summary.totalEarnings;
    this.totalRupeesEarned += summary.totalEarnings;

    if (!this.tutorialCompleted && this.tutorialStep <= 2 && summary.totalEarnings > 0) {
      if (this.tutorialStep === 2 || this.balance >= 110 || this.hasBucket) {
        this.tutorialStep = this.hasBambooStick ? 5 : this.hasBucket ? 4 : 3;
        this.save();
      }
    }

    return summary;
  }

  public startNextMorning(): void {
    this.day += 1;
    this.dayTime = 0;
    this.isNightfall = false;
    this.sunsetPromptShown = false;
    this.isNailClogged = false;
    this.bucketState = 'carried';
    this.placedBucketPos.set(0, 0, 0);
    this.save();
  }

  public unlockUpperTerrace(): boolean {
    if (this.balance < DEMO_GOAL_RUPEES) return false;
    this.upperTerraceUnlocked = true;
    this.save();
    return true;
  }

  public enableEndlessMode(): void {
    this.endlessMode = true;
    this.save();
  }

  public save(): void {
    try {
      const payload: SavedData = {
        day: this.day,
        balance: this.balance,
        unlocked: Array.from(this.unlocked),
        totalCashewsSkewered: this.totalCashewsSkewered,
        totalRupeesEarned: this.totalRupeesEarned,
        bestSkewerStreak: this.bestSkewerStreak,
        upperTerraceUnlocked: this.upperTerraceUnlocked,
        endlessMode: this.endlessMode,
        tutorialCompleted: this.tutorialCompleted,
        tutorialStep: this.tutorialStep,
        isMuted: this.isMuted,
        activeZone: this.activeZone,
        crateWildWetCount: this.crateWildWetCount,
        matWildDryingCount: this.matWildDryingCount,
        matWildDriedCount: this.matWildDriedCount
      };
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      this.hasSavedGame = true;
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  public load(): void {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) {
        this.hasSavedGame = false;
        return;
      }
      this.hasSavedGame = true;
      const data = JSON.parse(raw) as Partial<SavedData>;
      if (typeof data.day === 'number' && data.day >= 1) this.day = data.day;
      if (typeof data.balance === 'number' && data.balance >= 0) this.balance = data.balance;
      if (Array.isArray(data.unlocked)) {
        this.unlocked = new Set(data.unlocked);
      }
      // Migrate older saves that unlocked Bamboo Pole or Toplis before Paint Bucket existed
      if (
        (this.unlocked.has('bamboo_nail') ||
          this.unlocked.has('woven_topli') ||
          this.unlocked.has('jumbo_topli')) &&
        !this.unlocked.has('paint_bucket')
      ) {
        this.unlocked.add('paint_bucket');
      }
      if (typeof data.totalCashewsSkewered === 'number') {
        this.totalCashewsSkewered = data.totalCashewsSkewered;
      }
      if (typeof data.totalRupeesEarned === 'number') {
        this.totalRupeesEarned = data.totalRupeesEarned;
      }
      if (typeof data.bestSkewerStreak === 'number') {
        this.bestSkewerStreak = data.bestSkewerStreak;
      }
      if (typeof data.upperTerraceUnlocked === 'boolean') {
        this.upperTerraceUnlocked = data.upperTerraceUnlocked;
      }
      if (typeof data.endlessMode === 'boolean') {
        this.endlessMode = data.endlessMode;
      }
      if (typeof data.tutorialCompleted === 'boolean') {
        this.tutorialCompleted = data.tutorialCompleted;
      }
      if (typeof data.tutorialStep === 'number') {
        this.tutorialStep = data.tutorialStep;
      }
      if (typeof data.isMuted === 'boolean') {
        this.isMuted = data.isMuted;
      }
      this.activeZone =
        data.activeZone === 'courtyard' || data.activeZone === 'dongar'
          ? data.activeZone
          : 'courtyard';
      this.crateWildWetCount =
        typeof data.crateWildWetCount === 'number' && data.crateWildWetCount >= 0
          ? data.crateWildWetCount
          : 0;
      this.matWildDryingCount =
        typeof data.matWildDryingCount === 'number' && data.matWildDryingCount >= 0
          ? data.matWildDryingCount
          : 0;
      this.matWildDriedCount =
        typeof data.matWildDriedCount === 'number' && data.matWildDriedCount >= 0
          ? data.matWildDriedCount
          : 0;
      if (this.crateWildWetCount > this.crateWetCount) this.crateWildWetCount = this.crateWetCount;
      if (this.matWildDryingCount > this.matDryingCount) this.matWildDryingCount = this.matDryingCount;
      if (this.matWildDriedCount > this.matDriedCount) this.matWildDriedCount = this.matDriedCount;
      if (!this.tutorialCompleted) {
        if (this.hasBambooStick) {
          this.tutorialStep = Math.max(this.tutorialStep, 5);
        } else if (this.hasBucket) {
          this.tutorialStep = Math.max(this.tutorialStep, 4);
        }
      }
      this.bucketState = 'carried';
      this.placedBucketPos.set(0, 0, 0);
      this.bucketCount = 0;
      this.bucketCashews = [];
      this.pendingBucketCount = 0;
      this.isNightfall = false;
      if (
        !this.tutorialCompleted &&
        this.tutorialStep === 2 &&
        this.balance === 0 &&
        this.crateWetCount === 0
      ) {
        this.tutorialStep = 1;
      }
    } catch {
      this.hasSavedGame = false;
    }
  }

  public resetSave(): void {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {}
    this.hasSavedGame = false;
    this.activeZone = 'courtyard';
    this.day = 1;
    this.dayTime = 0;
    this.balance = 0;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    this.bucketState = 'carried';
    this.placedBucketPos.set(0, 0, 0);
    this.crateWetCount = 0;
    this.crateWildWetCount = 0;
    this.matDryingCount = 0;
    this.matWildDryingCount = 0;
    this.matDryElapsed = 0;
    this.matDriedCount = 0;
    this.matWildDriedCount = 0;
    this.skewered = [];
    this.isNailClogged = false;
    this.toolMode = 'nail';
    this.isCrouching = false;
    this.isNightfall = false;
    this.sunsetPromptShown = false;
    this.unlocked.clear();
    this.totalCashewsSkewered = 0;
    this.totalRupeesEarned = 0;
    this.bestSkewerStreak = 0;
    this.currentSkewerStreak = 0;
    this.upperTerraceUnlocked = false;
    this.endlessMode = false;
    this.tutorialStep = 0;
    this.tutorialPickedCount = 0;
    this.tutorialCompleted = false;
  }
}

<template>
  <div class="transitionView">
    <div class="via" v-if="badge">via {{badge}}</div>
    <div class="body">
    <!-- What object is being used -->
    <div class="leftSide">
      <CategoryTile v-if="tiles && tiles.actor" :info="tiles.actor" :open="open" @toggle="$emit('toggle')" />

      <ObjectImage class="transitionObject"
                  v-else-if="transition.decay"
                  hover="true"
                  :decay="transition.decay" />

      <ObjectImage class="transitionObject"
                  v-else-if="transition.actorID || transition.hand"
                  :hand="transition.hand" hover="true"
                  :object="actor"
                  :uses="transition.actorUses"
                  :clickable="transition.actorID && actor != selectedObject" />

      <div v-else class="placeholder"></div>

      <div v-if="twoOnLeft" class="plus">+</div>
      <div v-else class="gap"></div>

      <!-- What object is the target -->
      <CategoryTile v-if="tiles && tiles.target" :info="tiles.target" :open="open" @toggle="$emit('toggle')" />

      <ObjectImage class="transitionObject"
                  v-else-if="transition.targetID"
                  hover="true"
                  :object="target"
                  :uses="transition.targetUses"
                  :wildcard="wildcard"
                  :clickable="transition.targetID && target != selectedObject" />

      <ObjectImage class="transitionObject"
                  v-else-if="transition.targetPlayer"
                  hover="true"
                  player="true" />

      <ObjectImage class="transitionObject"
                  v-else
                  :ground="true"
                  hover="true" />
    </div>

    <div class="arrow"></div>

    <div class="rightSide">
      <!-- What does the used object become? -->
      <CategoryTile v-if="tiles && tiles.newActor" :info="tiles.newActor" :open="open" @toggle="$emit('toggle')" />

      <ObjectImage class="transitionObject"
                  v-else-if="showNewActor"
                  :hand="transition.hand" hover="true"
                  :weight="transition.newActorWeight"
                  :uses="transition.newActorUses"
                  :move="transition.move"
                  :object="newActor"
                  :clickable="newActor && newActor != selectedObject" />

      <div class="gap" v-if="showNewActor"></div>

      <!-- What does the target item become? -->
      <CategoryTile v-if="tiles && tiles.newTarget" :info="tiles.newTarget" :open="open" @toggle="$emit('toggle')" />

      <ObjectImage class="transitionObject"
                  v-else-if="transition.newTargetID"
                  hover="true"
                  :weight="transition.newTargetWeight"
                  :uses="transition.newTargetUses"
                  :move="transition.move"
                  :wildcard="wildcard"
                  :object="newTarget"
                  :extraObject="newExtraTarget"
                  :clickable="newTarget && newTarget != selectedObject" />

      <ObjectImage class="transitionObject"
                  v-else
                  :ground="true"
                  hover="true" />
    </div>
    </div>
  </div>
</template>

<script>
import GameObject from '../models/GameObject';

import ObjectImage from './ObjectImage';
import CategoryTile from './CategoryTile';

export default {
  props: ['transition', 'selectedObject', 'tiles', 'badge', 'open'],
  components: {
    ObjectImage,
    CategoryTile
  },
  computed: {
    twoOnLeft() {
      return this.transition.actorID || this.transition.decay || this.transition.hand;
    },
    actor () {
      return GameObject.find(this.transition.actorID);
    },
    target () {
      return GameObject.find(this.transition.targetID);
    },
    newActor () {
      return GameObject.find(this.transition.newActorID);
    },
    newTarget () {
      return GameObject.find(this.transition.newTargetID);
    },
    newExtraTarget () {
      return GameObject.find(this.transition.newExtraTargetID);
    },
    showNewActor() {
      return !this.transition.decay;
    },
    wildcard() {
      return this.showNewActor && (this.transition.targetID || 0) < 1 && (this.transition.newTargetID || 0) < 1;
    }
  }
}
</script>

<style scoped>
  .transitionView {
    overflow: hidden;

    display: flex;
    flex-direction: column;

    background-color: var(--tile);
    border-radius: var(--radius);
    margin-top: 10px;
  }

  .transitionView .leftSide {
    display: flex;
    align-items: center;
    padding: 10px;
    padding-right: 3px;
    background-color: var(--panel-raised);
  }

  .transitionView .rightSide {
    display: flex;
    align-items: center;
    padding: 10px;
    padding-left: 10px;
  }

  .transitionView .transitionObject {
    z-index: 1;
    position: relative;
    display: block;
    border: 1px solid transparent;
    background-color: var(--control);
    width: 70px;
    height: 70px;
  }
  .transitionView .transitionObject:hover {
    border: 1px solid var(--accent);
    background-color: var(--selected);
  }

  .transitionView .transitionObject.current {
    background-color: var(--tile-hover);
  }
  .transitionView .transitionObject.current:hover {
    border: 1px solid transparent;
  }

  .transitionView .placeholder {
    width: 75px;
    height: 70px;
  }

  .transitionView .plus {
    z-index: 1;
    font-size: 16pt;
    margin: 0 2px;
  }

  .transitionView .arrow {
    z-index: 0;
    height: 0;
    width: 0;
    background-color: var(--tile);
    border-top: 50px solid transparent;
    border-left: 25px solid var(--panel-raised);
    border-bottom: 50px solid transparent;
    margin: -10px;
    margin-left: 0;
    margin-right: 0;
  }

  .transitionView .gap {
    width: 15px;
  }

  .transitionView .body {
    display: flex;
    align-items: center;
  }

  .transitionView .via {
    padding: 5px 12px 0;
    font-size: 0.8rem;
    color: var(--muted);
  }
</style>

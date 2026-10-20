import {
  DefaultColorStyle,
  DefaultStylePanel,
  StylePanelArrowheadPicker,
  StylePanelArrowKindPicker,
  StylePanelDashPicker,
  StylePanelFillPicker,
  StylePanelFontPicker,
  StylePanelGeoShapePicker,
  StylePanelLabelAlignPicker,
  StylePanelOpacityPicker,
  StylePanelSection,
  StylePanelSizePicker,
  StylePanelSplinePicker,
  StylePanelTextAlignPicker,
  useStylePanelContext,
  type TLUiStylePanelProps,
} from "tldraw";

import { InkPicker } from "@/features/board/InkPicker";

// tldraw's style panel with its color grid replaced by the board's ink picker
// (DefaultStylePanelContent minus StylePanelColorPicker). The wrapper is
// tldraw's own, which keeps pointer moves inside the panel off the canvas and
// returns focus to the canvas on Escape.
function BoardStylePanelContent() {
  const { styles } = useStylePanelContext();
  return (
    <>
      {styles.get(DefaultColorStyle) !== undefined ? <InkPicker /> : null}
      <StylePanelSection>
        {/* Whole-shape opacity (tldraw's); the picker's opacity is the ink's. */}
        <div className="board-ink__label" style={{ padding: "4px 8px 0" }}>
          Shape opacity
        </div>
        <StylePanelOpacityPicker />
      </StylePanelSection>
      <StylePanelSection>
        <StylePanelFillPicker />
        <StylePanelDashPicker />
        <StylePanelSizePicker />
      </StylePanelSection>
      <StylePanelSection>
        <StylePanelFontPicker />
        <StylePanelTextAlignPicker />
        <StylePanelLabelAlignPicker />
      </StylePanelSection>
      <StylePanelSection>
        <StylePanelGeoShapePicker />
        <StylePanelArrowKindPicker />
        <StylePanelArrowheadPicker />
        <StylePanelSplinePicker />
      </StylePanelSection>
    </>
  );
}

export function BoardStylePanel(props: TLUiStylePanelProps) {
  return (
    <DefaultStylePanel {...props}>
      <BoardStylePanelContent />
    </DefaultStylePanel>
  );
}

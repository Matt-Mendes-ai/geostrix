# Which tools move to the new look (#5779)

Rules: [tool-design.md](tool-design.md). **A** = gains from the design (a layout pass). **B** = shared parts only. Order is how often a geologist is likely to open it, judged from the workflow: GeoStrix records no usage. Sizes are lines of code, as a guide to the work. Already done: X–Y scatter, Best intercepts, Grade statistics, Magnetics (Gravity and Radiometrics share its panel).

## Groups, in the order to do them

| # | Module | Tools |
|---|---|---|
| 1 | StrixViewer | A: ImportMappingModal (628), StripLog (556), LayerInspector (230). B: LayerStyleModal, AssayStyleModal |
| 2 | Geochem | A: AssayImportModal (468), QAQCPanel (388), CorrelationMatrix (283), CompositingModal (335). B: LevellingPanel |
| 3 | StrixViewer | A: DataQCModal, FenceDiagramModal, LevelPlanWindow. B: SectionEditModal, AttributeTableModal |
| 4 | 3D Modelling | A: ImplicitPane, GradeShellPane, StructuralPane, VeinPane. B: StackPane |
| 5 | 3D Modelling | A: GradeEstimationModal (1691), VariogramModal, GradeThicknessModal. B: BlockCalculatorModal, SettingsPane |
| 6 | Geochem | A: SurfaceImportModal, SurfacePlanMap, SurfaceQaqcPanel. B: SampleGridPanel, SurveyPlannerPanel |
| 7 | Geophysics | A: DownholeLogsPane, GradeTonnageModal, SpatialAnalysis. B: AddWebLayerModal, BlockModelMappingModal |
| 8 | Geophysics | A: DcipPanel (967), InversionPanel (1099), TemPane. B: Dcip3dPanel, Dcip3dArrayPanel, DcipMergePanel |
| 9 | Geological Mapping | A: SurfaceMappingPanel (1062), InterpretPane, StereonetModal. B: UnitPolygonPane, DownholeStructurePlot |
| 10 | Targeting | A: EvidenceOverlayPane (912), UndrilledZonesPane. B: ProbableGradePanel |
| 11 | Maps | A: SpectralIndexModal, GeoreferencerModal. B: HoleValueGridPanel, LocalGridPanel, MineGridPanel |
| 12 | 3D Modelling | A: ExplicitSurfacePanel (1426), MapModelPanel. B: SurfaceSolidsPanel, TrendsPanel, PredictivePanel |
| 13 | StrixViewer | A: CorePhotosDialog, CoreOrientationCalculator. B: SpectraDialog, MineralLogDialog, BoundaryInterceptsModal |
| 14 | Geophysics | A: FdemPane, BoreholeEmPane, MtSoundingsPane. B: TemInvertPanel, StructFitPanel |
| 15 | Geochem | B: CatchmentsPanel, McdAnomalyPanel, DomainsPanel, AlterationBoxModal, PublicGeochemModal |
| 16 | StrixViewer | B: DatabaseConnectModal, SQLWorkspaceModal, SurfaceQueryModal, SectionGeorefModal, SurfaceCompareModal, SolidToolsModal |
| 17 | 3D Modelling | B: ModellingCodesPane, LithoGroupsPane, AlterationPane, SculptPanel, GroupMineralsModal |
| 18 | Layout | B: GenerateAtlasModal, and the module's own side panel |
| last | Mine Design (hidden) | PitShellPane, PitDesignPane, NestedPitsPane, StopesPane, DesignStringsPane, DesignLinesPane, DumpPane |

The module side panels (Maps, Raster, Cartography, Geochem, Geophysics, the 3D sidebar) go with the first group of their module.

## Stay as they are

Questions, messages and app chrome, where a design adds nothing: StartDialogs (three), StepDialog, PromptModal, GuidedTool, SaveRecoveredModal, SampleDownloadModal, UpdatePrompt, LicensesModal, ShortcutsModal, ReportProblemModal, AiAccessModal, ProjectCrsModal, ProjectKmzDialog, ProjectReportModal, TableColumnsModal, DrillTableModal, HelpPane, LayerPickerModal, CollarZFromTerrain, IdentifyPanel, MapImportReview, LabCertificateModal, VolcanicCodesModal, BackgroundColourBox, FieldColourPanel, BasemapView (a map, not a form), MacrostratModal.

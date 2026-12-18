import llvm from '../..';

/**
 * Builds a minimal IR setup with debug info needed to call insertDeclare /
 * insertDbgValueIntrinsic:
 *   - a void(i32) function with a DISubprogram
 *   - an entry basic block containing an alloca for the parameter
 *   - a DILocalVariable for that parameter
 *   - an empty DIExpression
 *   - a DILocation pointing into the function's scope
 */
function buildDebugSetup() {
    const context = new llvm.LLVMContext();
    const theModule = new llvm.Module('DIBuilderTest', context);
    const diBuilder = new llvm.DIBuilder(theModule);

    const diFile = diBuilder.createFile('test.ts', '/src');
    const diCU = diBuilder.createCompileUnit(
        llvm.dwarf.SourceLanguage.DW_LANG_C,
        diFile,
        'llvm-bindings-test',
        false,
        '',
        0
    );

    const builder = new llvm.IRBuilder(context);

    // Build a simple void(i32) function
    const i32Ty = llvm.Type.getInt32Ty(context);
    const fnType = llvm.FunctionType.get(llvm.Type.getVoidTy(context), [i32Ty], false);
    const fn = llvm.Function.Create(fnType, llvm.Function.LinkageTypes.ExternalLinkage, 'testFn', theModule);

    // Attach debug info to the function
    const diIntTy = diBuilder.createBasicType('int', 32, llvm.dwarf.TypeKind.DW_ATE_signed);
    const diParamTypes = diBuilder.getOrCreateTypeArray([diIntTy]);
    const diSubroutineTy = diBuilder.createSubroutineType(diParamTypes);
    const diSubprogram = diBuilder.createFunction(
        diCU,
        'testFn',
        'testFn',
        diFile,
        1,
        diSubroutineTy,
        1,
        llvm.DINode.DIFlags.FlagZero,
        llvm.DISubprogram.DISPFlags.SPFlagDefinition
    );
    fn.setSubprogram(diSubprogram);

    // Build the entry block with an alloca for the parameter
    const entryBB = llvm.BasicBlock.Create(context, 'entry', fn);
    builder.SetInsertPoint(entryBB);
    const storage = builder.CreateAlloca(i32Ty, null, 'x');

    const diVar = diBuilder.createParameterVariable(
        diSubprogram,
        'x',
        1,
        diFile,
        1,
        diIntTy
    );
    const diExpr = diBuilder.createExpression();
    const diLoc = llvm.DILocation.get(context, 1, 0, diSubprogram);

    return { context, theModule, diBuilder, builder, fn, entryBB, storage, diVar, diExpr, diLoc };
}

describe('DIBuilder', () => {
    describe('insertDeclare', () => {
        test('inserts into a BasicBlock and returns an Instruction', () => {
            const { context, theModule, diBuilder, builder, fn, entryBB, storage, diVar, diExpr, diLoc } =
                buildDebugSetup();

            // Add a terminator so the block is valid
            builder.CreateRetVoid();

            const result = diBuilder.insertDeclare(storage, diVar, diExpr, diLoc, entryBB);
            diBuilder.finalize();

            expect(result).toBeInstanceOf(llvm.Instruction);
        });

        test('inserts before an Instruction and returns an Instruction', () => {
            const { theModule, diBuilder, builder, fn, entryBB, storage, diVar, diExpr, diLoc } =
                buildDebugSetup();

            const retInst = builder.CreateRetVoid();

            const result = diBuilder.insertDeclare(storage, diVar, diExpr, diLoc, retInst);
            diBuilder.finalize();

            expect(result).toBeInstanceOf(llvm.Instruction);
        });

        test('throws on wrong argument types', () => {
            const { theModule, diBuilder, builder, entryBB, storage, diVar, diExpr, diLoc } =
                buildDebugSetup();
            builder.CreateRetVoid();

            const insertDeclare = diBuilder.insertDeclare.bind(diBuilder) as any;
            expect(() => insertDeclare()).toThrow();
            expect(() => insertDeclare(storage, diVar, diExpr, diLoc)).toThrow();
        });
    });

    describe('insertDbgValueIntrinsic', () => {
        test('inserts into a BasicBlock and returns an Instruction', () => {
            const { theModule, diBuilder, builder, fn, entryBB, storage, diVar, diExpr, diLoc } =
                buildDebugSetup();

            builder.CreateRetVoid();

            const result = diBuilder.insertDbgValueIntrinsic(storage, diVar, diExpr, diLoc, entryBB);
            diBuilder.finalize();

            expect(result).toBeInstanceOf(llvm.Instruction);
        });

        test('inserts before an Instruction and returns an Instruction', () => {
            const { theModule, diBuilder, builder, fn, entryBB, storage, diVar, diExpr, diLoc } =
                buildDebugSetup();

            const retInst = builder.CreateRetVoid();

            const result = diBuilder.insertDbgValueIntrinsic(storage, diVar, diExpr, diLoc, retInst);
            diBuilder.finalize();

            expect(result).toBeInstanceOf(llvm.Instruction);
        });

        test('throws on wrong argument types', () => {
            const { theModule, diBuilder, builder, storage, diVar, diExpr, diLoc } =
                buildDebugSetup();
            builder.CreateRetVoid();

            const insertDbgValue = diBuilder.insertDbgValueIntrinsic.bind(diBuilder) as any;
            expect(() => insertDbgValue()).toThrow();
            expect(() => insertDbgValue(storage, diVar, diExpr, diLoc)).toThrow();
        });
    });

    describe('composite and pointer types', () => {
        test('createPointerType creates DIDerivedType (with pointee or null)', () => {
            const context = new llvm.LLVMContext();
            const theModule = new llvm.Module('PointerTypeTest', context);
            const diBuilder = new llvm.DIBuilder(theModule);
            const diFile = diBuilder.createFile('test.ts', '/src');
            const diCU = diBuilder.createCompileUnit(llvm.dwarf.SourceLanguage.DW_LANG_C, diFile, 'test', false, '', 0);

            const diCharTy = diBuilder.createBasicType('char', 8, llvm.dwarf.TypeKind.DW_ATE_signed_char);
            const charPtrTy = diBuilder.createPointerType(diCharTy, 64);
            const voidPtrTy = diBuilder.createPointerType(null, 64, 64, undefined, 'qualquer');

            expect(charPtrTy).toBeInstanceOf(llvm.DIDerivedType);
            expect(voidPtrTy).toBeInstanceOf(llvm.DIDerivedType);
            diBuilder.createGlobalVariableExpression(diCU, 'g_str', 'g_str', diFile, 1, charPtrTy, true);
            diBuilder.createGlobalVariableExpression(diCU, 'g_any', 'g_any', diFile, 2, voidPtrTy, true);
            diBuilder.finalize();
            const ir = theModule.print();
            expect(ir).toContain('DW_TAG_pointer_type');
            expect(ir).toContain('name: "qualquer"');
        });

        test('createStructType, createMemberType, replaceArrays, and createTypedef', () => {
            const context = new llvm.LLVMContext();
            const theModule = new llvm.Module('StructTypeTest', context);
            const diBuilder = new llvm.DIBuilder(theModule);
            const diFile = diBuilder.createFile('test.ts', '/src');
            const diCU = diBuilder.createCompileUnit(llvm.dwarf.SourceLanguage.DW_LANG_C, diFile, 'test', false, '', 0);

            const diIntTy = diBuilder.createBasicType('int', 32, llvm.dwarf.TypeKind.DW_ATE_signed);
            const structTy = diBuilder.createStructType(
                diCU,
                'Pessoa',
                diFile,
                1,
                64,
                64,
                llvm.DINode.DIFlags.FlagZero,
                null,
                null
            );
            expect(structTy).toBeInstanceOf(llvm.DICompositeType);

            const memberIdade = diBuilder.createMemberType(
                structTy,
                'idade',
                diFile,
                2,
                32,
                32,
                0,
                llvm.DINode.DIFlags.FlagPublic,
                diIntTy
            );
            expect(memberIdade).toBeInstanceOf(llvm.DIDerivedType);

            const elements = diBuilder.getOrCreateTypeArray([memberIdade]);
            diBuilder.replaceArrays(structTy, elements);

            const typedefTy = diBuilder.createTypedef(structTy, 'PessoaAlias', diFile, 3, diCU);
            expect(typedefTy).toBeInstanceOf(llvm.DIDerivedType);

            const ptrTy = diBuilder.createPointerType(structTy, 64);
            diBuilder.createGlobalVariableExpression(diCU, 'g_pessoa', 'g_pessoa', diFile, 4, ptrTy, true);
            diBuilder.createGlobalVariableExpression(diCU, 'g_alias', 'g_alias', diFile, 5, typedefTy, true);

            diBuilder.finalize();
            const ir = theModule.print();
            expect(ir).toContain('DW_TAG_structure_type');
            expect(ir).toContain('name: "Pessoa"');
            expect(ir).toContain('DW_TAG_member');
            expect(ir).toContain('name: "idade"');
            expect(ir).toContain('DW_TAG_typedef');
            expect(ir).toContain('name: "PessoaAlias"');
        });

        test('DataLayout.getTypeSizeInBits and getStructElementOffsetInBits', () => {
            const context = new llvm.LLVMContext();
            const dl = new llvm.DataLayout('e-m:w-p270:32:32-p271:32:32-p272:64:64-i64:64-i128:128-f80:128-n8:16:32:64-S128');
            const i32Ty = llvm.Type.getInt32Ty(context);
            const ptrTy = llvm.PointerType.get(context, 0);
            const structTy = llvm.StructType.create(context, [i32Ty, ptrTy], 'Demo');

            expect(dl.getTypeSizeInBits(i32Ty)).toBe(32);
            expect(dl.getStructElementOffsetInBits(structTy, 0)).toBe(0);
            expect(dl.getStructElementOffsetInBits(structTy, 1)).toBe(64);
        });
    });
});

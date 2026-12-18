#include "IR/index.h"
#include "Util/index.h"

void DataLayout::Init(Napi::Env env, Napi::Object &exports) {
    Napi::HandleScope scope(env);
    Napi::Function func = DefineClass(env, "DataLayout", {
            InstanceMethod("getStringRepresentation", &DataLayout::getStringRepresentation),
            InstanceMethod("getTypeAllocSize", &DataLayout::getTypeAllocSize),
            InstanceMethod("getTypeSizeInBits", &DataLayout::getTypeSizeInBits),
            InstanceMethod("getStructElementOffsetInBits", &DataLayout::getStructElementOffsetInBits)
    });
    constructor = Napi::Persistent(func);
    constructor.SuppressDestruct();
    exports.Set("DataLayout", func);
}

Napi::Object DataLayout::New(Napi::Env env, llvm::DataLayout *dl) {
    return constructor.New({Napi::External<llvm::DataLayout>::New(env, dl)});
}

bool DataLayout::IsClassOf(const Napi::Value &value) {
    return value.IsNull() || value.As<Napi::Object>().InstanceOf(constructor.Value());
}

llvm::DataLayout &DataLayout::Extract(const Napi::Value &value) {
    return Unwrap(value.As<Napi::Object>())->getLLVMPrimitive();
}

DataLayout::DataLayout(const Napi::CallbackInfo &info) : ObjectWrap(info) {
    Napi::Env env = info.Env();
    if (!info.IsConstructCall() || info.Length() == 0 ||
        !info[0].IsExternal() && !info[0].IsString()) {
        throw Napi::TypeError::New(env, ErrMsg::Class::DataLayout::constructor);
    }
    if (info[0].IsExternal()) {
        auto external = info[0].As<Napi::External<llvm::DataLayout>>();
        dataLayout = external.Data();
    } else if (info[0].IsString()) {
        dataLayout = new llvm::DataLayout(std::string(info[0].As<Napi::String>()));
    }
}

llvm::DataLayout &DataLayout::getLLVMPrimitive() {
    return *dataLayout;
}

Napi::Value DataLayout::getStringRepresentation(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    const std::string &dlStr = dataLayout->getStringRepresentation();
    return Napi::String::New(env, dlStr);
}

Napi::Value DataLayout::getTypeAllocSize(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    if (info.Length() == 1 && Type::IsClassOf(info[0])) {
        llvm::Type *type = Type::Extract(info[0]);
        auto allocSize = dataLayout->getTypeAllocSize(type);
        return Napi::Number::New(env, static_cast<double>(allocSize.getFixedValue()));
    }
    throw Napi::TypeError::New(env, ErrMsg::Class::DataLayout::getTypeAllocSize);
}

Napi::Value DataLayout::getTypeSizeInBits(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    if (info.Length() == 1 && Type::IsClassOf(info[0])) {
        llvm::Type *type = Type::Extract(info[0]);
        auto sizeInBits = dataLayout->getTypeSizeInBits(type);
        return Napi::Number::New(env, static_cast<double>(sizeInBits.getFixedValue()));
    }
    throw Napi::TypeError::New(env, ErrMsg::Class::DataLayout::getTypeSizeInBits);
}

Napi::Value DataLayout::getStructElementOffsetInBits(const Napi::CallbackInfo &info) {
    Napi::Env env = info.Env();
    if (info.Length() == 2 && StructType::IsClassOf(info[0]) && info[1].IsNumber()) {
        llvm::StructType *structType = StructType::Extract(info[0]);
        unsigned index = info[1].As<Napi::Number>().Uint32Value();
        const llvm::StructLayout *layout = dataLayout->getStructLayout(structType);
        return Napi::Number::New(env, static_cast<double>(layout->getElementOffsetInBits(index)));
    }
    throw Napi::TypeError::New(env, ErrMsg::Class::DataLayout::getStructElementOffsetInBits);
}

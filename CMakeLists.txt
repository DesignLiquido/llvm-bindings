cmake_minimum_required(VERSION 3.17)

if (CMAKE_HOST_WIN32)
    # The compiler checks run by project() build in the deepest directories of the whole build
    # (CMakeFiles/CMakeScratch/TryCompile-*), where MSBuild's file tracker fails with FTK1011 once
    # its log paths exceed 260 characters. The environment only reaches those checks: the actual
    # build is started by cmake-js afterwards and keeps tracking files for incremental builds.
    set(ENV{TrackFileAccess} false)
endif ()

project(llvm-bindings)

set(CMAKE_CXX_STANDARD 17)

set(CMAKE_MODULE_PATH ${CMAKE_SOURCE_DIR}/cmake)

include(CMakeJS)

include(LLVM)

include_directories(${CMAKE_JS_INC} include)

file(GLOB_RECURSE SOURCE_FILES "src/*.cpp")

add_library(${PROJECT_NAME} SHARED ${CMAKE_JS_SRC} ${SOURCE_FILES})

set_target_properties(${PROJECT_NAME} PROPERTIES PREFIX "" SUFFIX ".node" LINKER_LANGUAGE CXX)

if (MSVC)
    # cmake-js forces /MT (MultiThreaded static CRT), but LLVM prebuilt Windows
    # libraries are compiled with /MD (MultiThreadedDLL dynamic CRT). Override
    # per-target so the linker can resolve __imp_strdup, __imp_read, etc. from ucrtbase.dll.
    set_property(TARGET ${PROJECT_NAME} PROPERTY MSVC_RUNTIME_LIBRARY "MultiThreadedDLL")
endif ()

execute_process(
        COMMAND node -p "require('node-addon-api').include"
        WORKING_DIRECTORY ${CMAKE_SOURCE_DIR}
        OUTPUT_VARIABLE NODE_ADDON_API_DIR
)

string(REGEX REPLACE "[\r\n\"]" "" NODE_ADDON_API_DIR ${NODE_ADDON_API_DIR})

target_include_directories(${PROJECT_NAME} PRIVATE ${CMAKE_JS_INC} ${NODE_ADDON_API_DIR})

target_link_libraries(${PROJECT_NAME} ${CMAKE_JS_LIB} ${LLVM_LIBS})

add_definitions(-DNAPI_VERSION=8)
